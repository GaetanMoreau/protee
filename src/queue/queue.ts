import { processInWorker, ProcessingError } from '../processing/client.ts';
import type { Size } from '../processing/dimensions.ts';
import { readMetadata, type PhotoMetadata } from '../processing/exif.ts';
import { isAcceptedInput, isHeifInput, outputFormats, outputName, type OutputFormat } from '../processing/formats.ts';
import type { Progress } from '../processing/pipeline.ts';
import type { ErrorKind } from '../processing/worker.ts';

export interface Settings {
  format: OutputFormat;
  quality: number;
  maxWidth: number | undefined;
  maxHeight: number | undefined;
  stripMetadata: boolean;
}

export interface Output {
  blob: Blob;
  url: string;
  /** Nom de sortie, avant la numérotation des doublons (voir uniqueNames). */
  name: string;
  source: Size;
  size: Size;
  /** Réglages avec lesquels l'image a été produite. */
  settings: Settings;
}

export interface ItemError {
  kind: ErrorKind | 'unsupported';
  message: string;
}

/** Pendant une relance, `previous` garde le résultat précédent à l'écran jusqu'à l'arrivée du nouveau. */
export type ItemState =
  | { kind: 'waiting'; previous: Output | undefined }
  | { kind: 'working'; progress: Progress; previous: Output | undefined }
  | { kind: 'done'; output: Output }
  | { kind: 'error'; error: ItemError }
  | { kind: 'cancelled' };

export interface Item {
  id: number;
  file: File;
  /**
   * Vignette et original de la comparaison : adresse blob: du fichier d'origine. Absente pour un
   * format non pris en charge, et pour un HEIC jusqu'à la fin de son premier traitement.
   */
  preview: string | undefined;
  /** Position GPS dans l'EXIF ; undefined tant que l'EXIF n'est pas lu. */
  gps: boolean | undefined;
  /** Réessayée en réduisant l'image dès le décodage, après un manque de mémoire. */
  reduced: boolean;
  /** Réglages propres à cette image, à la place des réglages communs. */
  override: Settings | undefined;
  state: ItemState;
}

export type DoneItem = Item & { state: { kind: 'done' } };

// Plus grande toile permise par Safari (4096 × 4096) : la limite la plus basse des navigateurs courants.
const reducedPixels = 16_777_216;
// L'EXIF d'un JPEG est en tête de fichier ; inutile de lire toute la photo pour le trouver.
const jpegHeaderBytes = 256 * 1024;
// Un curseur ou un nombre en cours de saisie change à chaque pas : on attend qu'il se pose.
export const settleDelay = 300;

const messages: Record<Exclude<ErrorKind, 'offline'> | 'unsupported', string> = {
  unsupported: 'Format non pris en charge : seulement JPEG, PNG, WebP, AVIF, GIF et HEIC.',
  memory: 'Image trop grande pour la mémoire de ce navigateur.',
  unreadable: 'Image illisible : le fichier est peut-être abîmé.',
  other: 'La conversion a échoué',
};

export function isDone(item: Item): item is DoneItem {
  return item.state.kind === 'done';
}

export function isActive(item: Item): boolean {
  return item.state.kind === 'waiting' || item.state.kind === 'working';
}

/** Résultat à montrer : celui de l'image terminée, ou le précédent pendant une relance. */
export function shownOutput(state: ItemState): Output | undefined {
  if (state.kind === 'done') return state.output;
  if (state.kind === 'waiting' || state.kind === 'working') return state.previous;
  return undefined;
}

/** Les réglages qui comptent pour ce format : la qualité du PNG ou les métadonnées de l'AVIF n'y changent rien. */
function effective(settings: Settings): string {
  const { lossy, metadata } = outputFormats[settings.format];
  return JSON.stringify({
    ...settings,
    quality: lossy ? settings.quality : undefined,
    stripMetadata: metadata ? settings.stripMetadata : true,
  });
}

/** Réglages qui s'appliquent à l'image : les siens s'il y en a, sinon les communs. */
export function settingsFor(item: Item, common: Settings): Settings {
  return item.override ?? common;
}

/** Image terminée avec d'autres réglages que ceux qui s'appliquent à elle aujourd'hui. */
export function isOutdated(item: Item, common: Settings): item is DoneItem {
  return item.state.kind === 'done' && effective(item.state.output.settings) !== effective(settingsFor(item, common));
}

/**
 * File d'attente des images : chaque image passe par le pool de workers avec les réglages communs.
 * Changer les réglages s'applique aux images en attente et en cours ; les terminées gardent leur
 * résultat jusqu'à ce qu'on les relance. Une erreur n'arrête jamais les autres.
 * Les adresses blob: (vignettes, fichiers produits) sont libérées dès qu'elles ne servent plus.
 */
export class Queue {
  #items: readonly Item[] = [];
  #settings: Settings;
  readonly #listeners = new Set<() => void>();
  readonly #jobs = new Map<number, AbortController>();
  readonly #metadata = new Map<number, Promise<PhotoMetadata | undefined>>();
  readonly #overrideTimers = new Map<number, ReturnType<typeof setTimeout>>();
  #nextId = 0;

  constructor(settings: Settings) {
    this.#settings = settings;
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  readonly getSnapshot = (): readonly Item[] => this.#items;

  /** Les réglages affichés s'appliquent tout de suite, sans attendre qu'ils se posent. */
  add(files: Iterable<File>, settings: Settings) {
    this.setSettings(settings);
    const added = [...files].map((file): Item => {
      const id = this.#nextId++;
      if (!isAcceptedInput(file)) {
        const error = { kind: 'unsupported', message: messages.unsupported } as const;
        return { id, file, preview: undefined, gps: undefined, reduced: false, override: undefined, state: { kind: 'error', error } };
      }
      // Un HEIC ne s'affiche que dans Safari : sa vignette attend la fin du traitement (damier d'ici là).
      const preview = isHeifInput(file) ? undefined : URL.createObjectURL(file);
      return { id, file, preview, gps: undefined, reduced: false, override: undefined, state: { kind: 'waiting', previous: undefined } };
    });
    this.#commit([...this.#items, ...added]);
    for (const item of added) {
      if (item.state.kind === 'error') continue;
      const header = item.file.type === 'image/jpeg' ? item.file.slice(0, jpegHeaderBytes) : item.file;
      const metadata = header.arrayBuffer().then(
        (buffer) => readMetadata(new Uint8Array(buffer)),
        () => undefined,
      );
      this.#metadata.set(item.id, metadata);
      void metadata.then((found) => {
        this.#update(item.id, (current) => ({ ...current, gps: found?.gps ?? false }));
      });
      this.#start(item.id);
    }
  }

  setSettings(settings: Settings) {
    if (JSON.stringify(settings) === JSON.stringify(this.#settings)) return;
    this.#settings = settings;
    for (const item of this.#items) if (isActive(item) && !item.override) this.#start(item.id);
  }

  /**
   * Donne à une image ses propres réglages (undefined : retour aux réglages communs). Elle est
   * relancée quand ils se sont posés, sauf si son résultat correspond déjà.
   */
  setOverride(id: number, override: Settings | undefined) {
    this.#update(id, (item) => ({ ...item, override }));
    clearTimeout(this.#overrideTimers.get(id));
    this.#overrideTimers.set(
      id,
      setTimeout(() => {
        this.#overrideTimers.delete(id);
        const item = this.#items.find((candidate) => candidate.id === id);
        if (!item || (item.state.kind === 'error' && item.state.error.kind === 'unsupported')) return;
        if (item.state.kind === 'done' && !isOutdated(item, this.#settings)) return;
        this.#start(id);
      }, settleDelay),
    );
  }

  /** Relance une image annulée ou en erreur ; `reduce` la réduit dès le décodage. */
  relaunch(id: number, settings: Settings, reduce = false) {
    this.setSettings(settings);
    if (reduce) this.#update(id, (item) => ({ ...item, reduced: true }));
    this.#start(id);
  }

  /** Relance les images terminées avec d'autres réglages que ceux donnés. */
  relaunchOutdated(settings: Settings) {
    this.setSettings(settings);
    for (const item of this.#items) if (isOutdated(item, settings)) this.#start(item.id);
  }

  /** Une image annulée pendant une relance retrouve son résultat précédent ; les autres passent à « Annulée ». */
  cancelRemaining() {
    for (const item of this.#items) {
      if (!isActive(item)) continue;
      this.#jobs.get(item.id)?.abort();
      this.#jobs.delete(item.id);
      this.#update(item.id, (current) => {
        const previous = shownOutput(current.state);
        return { ...current, state: previous ? { kind: 'done', output: previous } : { kind: 'cancelled' } };
      });
    }
  }

  /** Retire une image, en cours ou non : son traitement s'arrête, ses adresses sont libérées. */
  remove(id: number) {
    this.#remove((item) => item.id === id);
  }

  removeFailed() {
    this.#remove((item) => item.state.kind === 'error' || item.state.kind === 'cancelled');
  }

  clear() {
    this.#remove(() => true);
  }

  #start(id: number) {
    const item = this.#items.find((candidate) => candidate.id === id);
    if (!item) return;
    this.#jobs.get(id)?.abort();
    const controller = new AbortController();
    const { signal } = controller;
    this.#jobs.set(id, controller);
    this.#update(id, (current) => ({ ...current, state: { kind: 'waiting', previous: shownOutput(current.state) } }));

    const settings = settingsFor(item, this.#settings);
    const { format, quality, maxWidth, maxHeight, stripMetadata } = settings;
    const job = async () => {
      const exif = stripMetadata ? undefined : (await this.#metadata.get(id))?.exif;
      const maxPixels = item.reduced ? reducedPixels : undefined;
      const options = { format, quality, maxWidth, maxHeight, exif, maxPixels, previewReady: item.preview !== undefined };
      return processInWorker(item.file, options, {
        signal,
        onProgress: (progress) => {
          this.#update(id, (current) => ({
            ...current,
            state: { kind: 'working', progress, previous: shownOutput(current.state) },
          }));
        },
      });
    };
    job()
      .then(
        (result) => {
          if (signal.aborted) return;
          const blob = new Blob([result.data], { type: outputFormats[format].mimeType });
          const output: Output = {
            blob,
            url: URL.createObjectURL(blob),
            name: outputName(item.file.name, format),
            source: result.source,
            size: { width: result.width, height: result.height },
            settings,
          };
          // Premier traitement d'un HEIC : l'aperçu du worker, ou le fichier si le navigateur sait l'afficher.
          this.#update(id, (current) => ({
            ...current,
            preview: current.preview ?? URL.createObjectURL(result.preview ?? current.file),
            state: { kind: 'done', output },
          }));
        },
        (error: unknown) => {
          if (signal.aborted) return;
          const kind = error instanceof ProcessingError ? error.kind : 'other';
          const detail = error instanceof Error ? error.message : String(error);
          this.#update(id, (current) => {
            // Pendant la lecture, seul le lecteur HEIC se télécharge ; ensuite, c'est l'encodeur.
            const reading = current.state.kind === 'working' && current.state.progress.stage === 'decode';
            const missing = reading ? 'le lecteur HEIC' : `l’encodeur ${outputFormats[format].label}`;
            const message =
              kind === 'offline'
                ? `Hors ligne : ${missing} n’est pas encore sur cet appareil. Il se télécharge une fois, en ligne.`
                : kind === 'other'
                  ? `${messages.other} : ${detail}.`
                  : messages[kind];
            return { ...current, state: { kind: 'error', error: { kind, message } } };
          });
        },
      )
      .finally(() => {
        if (this.#jobs.get(id) === controller) this.#jobs.delete(id);
      });
  }

  #update(id: number, change: (item: Item) => Item) {
    this.#commit(
      this.#items.map((item) => {
        if (item.id !== id) return item;
        const next = change(item);
        const shown = shownOutput(item.state);
        if (shown && shown !== shownOutput(next.state)) URL.revokeObjectURL(shown.url);
        return next;
      }),
    );
  }

  #remove(predicate: (item: Item) => boolean) {
    const [removed, kept] = [this.#items.filter(predicate), this.#items.filter((item) => !predicate(item))];
    for (const item of removed) {
      clearTimeout(this.#overrideTimers.get(item.id));
      this.#overrideTimers.delete(item.id);
      this.#jobs.get(item.id)?.abort();
      this.#jobs.delete(item.id);
      this.#metadata.delete(item.id);
      if (item.preview) URL.revokeObjectURL(item.preview);
      const shown = shownOutput(item.state);
      if (shown) URL.revokeObjectURL(shown.url);
    }
    this.#commit(kept);
  }

  #commit(items: readonly Item[]) {
    this.#items = items;
    for (const listener of this.#listeners) listener();
  }
}
