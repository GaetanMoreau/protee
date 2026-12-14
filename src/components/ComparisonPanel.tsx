import { useId } from 'react';
import { describeSettings, formatDimensions, formatSize } from '../format.ts';
import { outputFormats } from '../processing/formats.ts';
import { settingsFor, type Item, type Queue, type Settings } from '../queue/queue.ts';
import { listHash } from '../route.ts';
import { PinIcon } from './icons.tsx';
import { Change } from './ImageRow.tsx';
import { SettingsFields } from './SettingsFields.tsx';
import { describeState } from './status.ts';
import '../styles/settings.css';

interface Props {
  item: Item;
  queue: Queue;
  /** Réglages communs. */
  settings: Settings;
  downloadName: string | undefined;
}

/** Résultat d'une image, sa position GPS, et ses réglages propres s'il lui en faut. */
export function ComparisonPanel({ item, queue, settings, downloadName }: Props) {
  const id = useId();
  const { file, state, override } = item;
  const output = state.kind === 'done' ? state.output : undefined;
  const current = settingsFor(item, settings);
  // Ce que dit le fichier affiché ; pendant une relance, ce que dira le prochain.
  const used = output?.settings ?? current;
  const source = override ? 'propres à cette image' : 'communs';

  let gpsNotice = '';
  if (!outputFormats[used.format].metadata) gpsNotice = 'Elle est retirée du fichier produit : l’AVIF ne garde pas les métadonnées.';
  else if (used.stripMetadata) gpsNotice = `Elle est retirée du fichier produit, comme le prévoient les réglages ${source}.`;
  else gpsNotice = `Elle est gardée dans le fichier produit, comme le prévoient les réglages ${source}.`;

  return (
    <aside className="panel" aria-labelledby={`${id}-title`}>
      <div className="result">
        <h2 className="section-title" id={`${id}-title`}>
          Résultat
        </h2>
        {output ? (
          <>
            <p className="total total--large">
              {formatSize(output.blob.size)} <Change before={file.size} after={output.blob.size} />
            </p>
            <p className="result-meta">
              {formatDimensions(output.source)} → {formatDimensions(output.size)} · avant {formatSize(file.size)}
            </p>
          </>
        ) : (
          <p className="result-meta" role="status">
            {describeState(item, current.format)}
          </p>
        )}
      </div>

      {item.gps && (
        <div className="notice">
          <PinIcon />
          <p>Cette photo contient une position GPS. {gpsNotice}</p>
        </div>
      )}

      <label className="checkbox checkbox--separated">
        <input
          type="checkbox"
          checked={override !== undefined}
          onChange={(event) => { queue.setOverride(item.id, event.currentTarget.checked ? settings : undefined); }}
        />
        Réglages propres à cette image
      </label>
      <SettingsFields
        settings={current}
        disabled={!override}
        legend={override ? undefined : `Réglages communs utilisés : ${describeSettings(settings)}.`}
        onChange={(next) => { queue.setOverride(item.id, next); }}
      />

      <div className="panel-actions">
        {output && (
          <a className="button button--primary" href={output.url} download={downloadName}>
            Télécharger {downloadName}
          </a>
        )}
        <a className="button" href={listHash}>
          Retour à la liste
        </a>
      </div>
    </aside>
  );
}
