import { useId, useState } from 'react';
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

      <SettingsFields settings={settings} onChange={onChange} />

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
