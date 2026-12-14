import { formatSize, plural } from '../format.ts';
import { outputFormats } from '../processing/formats.ts';
import type { Item, Queue, Settings } from '../queue/queue.ts';
import { fileInputId } from './Dropzone.tsx';
import { PinIcon } from './icons.tsx';
import { Change, ImageRow } from './ImageRow.tsx';
import '../styles/image-list.css';

interface Props {
  items: readonly Item[];
  queue: Queue;
  settings: Settings;
  downloadNames: ReadonlyMap<number, string>;
  onKeepGps: () => void;
}

export function ImageList({ items, queue, settings, downloadNames, onKeepGps }: Props) {
  const count = (kind: Item['state']['kind']) => items.filter((item) => item.state.kind === kind).length;
  const [done, working, waiting, failed, cancelled] = [
    count('done'),
    count('working'),
    count('waiting'),
    count('error'),
    count('cancelled'),
  ];

  // Le bouton supprimé emporterait le focus : il passe à l'image voisine, ou au choix des fichiers.
  function remove(item: Item) {
    const index = items.indexOf(item);
    const neighbour = items[index + 1] ?? items[index - 1];
    document.getElementById(neighbour ? `remove-${String(neighbour.id)}` : fileInputId)?.focus();
    queue.remove(item.id);
  }
  const active = working + waiting > 0;
  const canKeep = outputFormats[settings.format].metadata;
  const gpsKept = !settings.stripMetadata && canKeep;
  const withGps = items.filter((item) => item.gps).length;

  const title = [
    plural(items.length, 'image', 'images'),
    done && plural(done, 'terminée', 'terminées'),
    working && `${String(working)} en cours`,
    waiting && `${String(waiting)} en attente`,
    failed && `${String(failed)} en erreur`,
    cancelled && plural(cancelled, 'annulée', 'annulées'),
  ].filter(Boolean);

  return (
    <>
      <div className="list-header">
        <div className="list-header-line">
          <h2 className="section-title">{title.join(' · ')}</h2>
          {active ? (
            <button type="button" className="button button--small" onClick={() => { queue.cancelRemaining(); }}>
              Annuler le reste
            </button>
          ) : (
            done > 0 && <Total items={items} />
          )}
        </div>
        {active && (
          <div
            className="batch-meter"
            role="progressbar"
            aria-label="Progression du lot"
            aria-valuemin={0}
            aria-valuemax={items.length}
            aria-valuenow={done + failed}
          >
            <div className="batch-meter-done" style={{ flexGrow: done + failed }} />
            <div className="batch-meter-working" style={{ flexGrow: working }} />
            <div style={{ flexGrow: waiting }} />
          </div>
        )}
      </div>

      {items.length > 1 && withGps > 0 && !gpsKept && (
        <div className="banner" role="note">
          <PinIcon />
          <p className="banner-text">
            <strong>
              {withGps === 1 ? '1 photo contient' : `${String(withGps)} photos contiennent`} une position GPS.
            </strong>{' '}
            {canKeep
              ? 'Elle sera retirée, comme le prévoient les réglages.'
              : 'Elle sera retirée : l’AVIF ne garde pas les métadonnées.'}
          </p>
          {canKeep && (
            <button type="button" className="button button--small" onClick={onKeepGps}>
              Garder la position
            </button>
          )}
        </div>
      )}

      <ul className="image-list">
        {items.map((item) => (
          <ImageRow
            key={item.id}
            item={item}
            downloadName={downloadNames.get(item.id)}
            settings={settings}
            onRelaunch={(reduce) => { queue.relaunch(item.id, settings, reduce); }}
            onRemove={() => { remove(item); }}
          />
        ))}
      </ul>
    </>
  );
}

/** Poids total des images terminées, avant et après. */
export function Total({ items, large = false }: { items: readonly Item[]; large?: boolean }) {
  let before = 0;
  let after = 0;
  for (const item of items) {
    if (item.state.kind !== 'done') continue;
    before += item.file.size;
    after += item.state.output.blob.size;
  }
  return (
    <p className={large ? 'total total--large' : 'total'}>
      {formatSize(before)} → {formatSize(after)} <Change before={before} after={after} />
    </p>
  );
}
