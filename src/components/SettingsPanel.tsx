import { useId, useState } from 'react';
import { describeSettings } from '../format.ts';
import { isActive, isDone, isOutdated, type Item, type Queue, type Settings } from '../queue/queue.ts';
import { saveFile, zipFiles } from '../queue/zip.ts';
import { Total } from './ImageList.tsx';
import { SettingsFields } from './SettingsFields.tsx';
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
  // Sur téléphone seulement, les réglages se replient en une ligne.
  const [open, setOpen] = useState(false);
  const ready = items.filter(isDone);
  // Une seule image prête : son fichier directement, pas un zip qui ne contiendrait qu'elle.
  const single = ready.length === 1 ? ready[0] : undefined;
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
    <aside className={open ? 'panel panel--open' : 'panel'} aria-labelledby={`${id}-title`}>
      <h2 className="section-title panel-title" id={`${id}-title`}>
        Réglages
      </h2>
      <div className="settings-summary">
        <p>{describeSettings(settings, 'short')}</p>
        <button
          type="button"
          className="button button--small"
          aria-expanded={open}
          aria-controls={items.length > 0 ? `${id}-body ${id}-secondary` : `${id}-body`}
          onClick={() => { setOpen(!open); }}
        >
          {open ? 'Fermer' : 'Modifier'}
          <span className="visually-hidden"> les réglages</span>
        </button>
      </div>

      <div className="panel-body" id={`${id}-body`}>
        <SettingsFields settings={settings} onChange={onChange} />

        {outdated > 0 && (
          <button type="button" className="button" onClick={() => { queue.relaunchOutdated(settings); }}>
            {outdated === 1 ? 'Relancer l’image terminée' : `Relancer les ${String(outdated)} terminées`}
          </button>
        )}

        {active && ready.length > 0 && (
          <div className="panel-gain">
            <h2 className="section-title">Gain jusqu’ici</h2>
            <Total items={items} large />
          </div>
        )}
      </div>

      {items.length > 0 && (
        <div className="panel-actions">
          {/* Sur téléphone, fixé en bas de l'écran. */}
          <div className="panel-download">
            {single ? (
              <a
                className="button button--primary"
                href={single.state.output.url}
                download={downloadNames.get(single.id) ?? single.state.output.name}
              >
                {items.length === 1 ? 'Télécharger l’image' : 'Télécharger l’image prête'}
              </a>
            ) : (
              <button
                type="button"
                className="button button--primary"
                disabled={ready.length === 0 || zipping}
                onClick={() => void downloadAll()}
              >
                {downloadLabel(active, ready.length, items.length)}
              </button>
            )}
          </div>
          <div className="panel-secondary" id={`${id}-secondary`}>
            {failed && (
              <button type="button" className="button" onClick={() => { queue.removeFailed(); }}>
                Retirer les images en erreur
              </button>
            )}
            <button type="button" className="button" onClick={() => { queue.clear(); }}>
              Vider la liste
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}

/** Le zip, à partir de deux images ; en cours de lot, il ne contient que les prêtes : le bouton le dit. */
function downloadLabel(active: boolean, ready: number, total: number): string {
  if (total === 1) return 'Télécharger l’image';
  if (!active || ready === 0) return 'Tout télécharger (.zip)';
  return `Télécharger les ${String(ready)} prêtes (.zip)`;
}
