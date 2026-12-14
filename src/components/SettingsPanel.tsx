import { useId, useState } from 'react';
import { outputFormats, type OutputFormat } from '../processing/formats.ts';
import { isActive, isDone, isOutdated, type Item, type Queue, type Settings } from '../queue/queue.ts';
import { saveFile, zipFiles } from '../queue/zip.ts';
import { Total } from './ImageList.tsx';
import '../styles/settings.css';

interface Props {
  settings: Settings;
  onChange: (settings: Settings) => void;
  items: readonly Item[];
  queue: Queue;
  downloadNames: ReadonlyMap<number, string>;
}

export function SettingsPanel({ settings, onChange, items, queue, downloadNames }: Props) {
  const id = useId();
  const [zipping, setZipping] = useState(false);
  const change = (patch: Partial<Settings>) => { onChange({ ...settings, ...patch }); };
  const { lossy, metadata } = outputFormats[settings.format];
  const ready = items.filter(isDone);
  const active = items.some(isActive);
  const failed = items.some((item) => item.state.kind === 'error' || item.state.kind === 'cancelled');
  const outdated = items.filter((item) => isOutdated(item, settings)).length;

  async function downloadAll() {
    setZipping(true);
    try {
      const files = ready.map((item) => ({ name: downloadNames.get(item.id) ?? item.state.output.name, blob: item.state.output.blob }));
      saveFile(await zipFiles(files), 'proteus.zip');
    } finally {
      setZipping(false);
    }
  }

  return (
    <aside className="panel" aria-labelledby={`${id}-title`}>
      <h2 className="section-title" id={`${id}-title`}>
        Réglages
      </h2>

      <fieldset className="field">
        <legend className="field-label">Format de sortie</legend>
        <div className="segmented">
          {Object.entries(outputFormats).map(([value, { label }]) => (
            <label key={value} className="segmented-option">
              <input
                type="radio"
                name={`${id}-format`}
                value={value}
                checked={settings.format === value}
                onChange={() => { change({ format: value as OutputFormat }); }}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="field">
        <label className="field-label field-label--split" htmlFor={`${id}-quality`}>
          Qualité
          {/* Affichage visuel seulement : le curseur annonce déjà sa valeur aux lecteurs d'écran. */}
          <span className="field-value" aria-hidden="true">
            {lossy ? settings.quality : '—'}
          </span>
        </label>
        <input
          id={`${id}-quality`}
          type="range"
          min={1}
          max={100}
          value={settings.quality}
          disabled={!lossy}
          aria-describedby={lossy ? undefined : `${id}-quality-hint`}
          onChange={(event) => { change({ quality: event.currentTarget.valueAsNumber }); }}
        />
        {!lossy && (
          <p className="field-hint" id={`${id}-quality-hint`}>
            Sans objet : le PNG est sans perte.
          </p>
        )}
      </div>

      <div className="field-pair">
        <SizeField id={`${id}-width`} label="Largeur maximale" value={settings.maxWidth} onChange={(maxWidth) => { change({ maxWidth }); }} />
        <SizeField id={`${id}-height`} label="Hauteur maximale" value={settings.maxHeight} onChange={(maxHeight) => { change({ maxHeight }); }} />
      </div>

      <div className="option-box">
        <label className="checkbox">
          <input
            type="checkbox"
            checked={settings.stripMetadata}
            aria-describedby={`${id}-metadata-hint`}
            onChange={(event) => { change({ stripMetadata: event.currentTarget.checked }); }}
          />
          Retirer la position GPS et les autres métadonnées
        </label>
        <p className="field-hint" id={`${id}-metadata-hint`}>
          Conseillé avant de publier une photo. Décochez pour garder le lieu, la date et l’appareil (sauf en AVIF).
          {!metadata && <strong> En AVIF, elles sont toujours retirées : l’encodeur ne les écrit pas.</strong>}
        </p>
      </div>

      {outdated > 0 && (
        <button type="button" className="button" onClick={() => { queue.relaunchOutdated(settings); }}>
          {outdated === 1
            ? 'Relancer l’image terminée avec les nouveaux réglages'
            : `Relancer les ${String(outdated)} terminées avec les nouveaux réglages`}
        </button>
      )}

      {active && ready.length > 0 && (
        <div className="panel-gain">
          <h2 className="section-title">Gain jusqu’ici</h2>
          <Total items={items} large />
        </div>
      )}

      {items.length > 0 && (
        <div className="panel-actions">
          <button
            type="button"
            className="button button--primary"
            disabled={ready.length === 0 || zipping}
            onClick={() => void downloadAll()}
          >
            {zipLabel(active, ready.length)}
          </button>
          {failed && (
            <button type="button" className="button" onClick={() => { queue.removeFailed(); }}>
              Retirer les images en erreur
            </button>
          )}
          <button type="button" className="button" onClick={() => { queue.clear(); }}>
            Vider la liste
          </button>
        </div>
      )}
    </aside>
  );
}

/** En cours de lot, le zip ne contient que les images déjà prêtes : le bouton le dit. */
function zipLabel(active: boolean, ready: number): string {
  if (!active || ready === 0) return 'Tout télécharger (.zip)';
  return ready === 1 ? 'Télécharger l’image prête (.zip)' : `Télécharger les ${String(ready)} prêtes (.zip)`;
}

interface SizeFieldProps {
  id: string;
  label: string;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
}

function SizeField({ id, label, value, onChange }: SizeFieldProps) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className="input-unit">
        <input
          id={id}
          type="number"
          min={1}
          step={1}
          placeholder="Aucune"
          value={value ?? ''}
          onChange={(event) => {
            const number = event.currentTarget.valueAsNumber;
            onChange(Number.isFinite(number) && number >= 1 ? Math.round(number) : undefined);
          }}
        />
        <span aria-hidden="true">px</span>
      </div>
    </div>
  );
}
