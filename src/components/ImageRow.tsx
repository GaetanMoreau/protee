import { formatChange, formatDimensions, formatSize } from '../format.ts';
import type { Size } from '../processing/dimensions.ts';
import { outputFormats, type OutputFormat } from '../processing/formats.ts';
import type { Progress } from '../processing/pipeline.ts';
import { isOutdated, type Item, type Settings } from '../queue/queue.ts';
import { DownloadIcon, WarningIcon } from './icons.tsx';

interface Props {
  item: Item;
  /** Nom du fichier produit, numéroté s'il existe déjà dans la liste. */
  downloadName: string | undefined;
  /** Réglages affichés : ceux d'une image terminée peuvent être plus anciens. */
  settings: Settings;
  onRelaunch: (reduce: boolean) => void;
}

// Les encodeurs ne disent pas où ils en sont : la barre avance par étape.
const stages: Record<Progress['stage'], { share: number; label: (format: OutputFormat) => string }> = {
  decode: { share: 0.15, label: () => 'Décodage' },
  resize: { share: 0.35, label: () => 'Redimensionnement' },
  encode: { share: 0.6, label: (format) => `Encodage ${outputFormats[format].label}` },
};

export function ImageRow({ item, downloadName, settings, onRelaunch }: Props) {
  const { file, state } = item;
  const { format, stripMetadata } = state.kind === 'done' ? state.output.settings : settings;
  const gpsKept = !stripMetadata && outputFormats[format].metadata;
  const inProgress = state.kind === 'waiting' || state.kind === 'working' || state.kind === 'done';
  return (
    <li className="image-row">
      {item.preview ? (
        <img className="thumbnail" src={item.preview} alt="" width={56} height={42} decoding="async" loading="lazy" />
      ) : (
        <span className="thumbnail thumbnail--empty" />
      )}
      <div className="image-row-name">
        <p className="image-row-title">{file.name}</p>
        <p className="image-row-meta">{describe(item)}</p>
      </div>
      {isOutdated(item, settings) && <span className="tag tag--muted">Réglages modifiés</span>}
      {item.gps && inProgress && <span className="tag">{gpsKept ? 'GPS gardé' : 'GPS retiré'}</span>}
      {state.kind === 'waiting' && <span className="image-row-status">En attente</span>}
      {state.kind === 'working' && (
        <div className="image-row-progress">
          <div
            className="meter"
            role="progressbar"
            aria-label={`Progression de ${file.name}`}
            aria-valuetext={stages[state.progress.stage].label(format)}
          >
            <div className="meter-fill" style={{ inlineSize: `${String(stages[state.progress.stage].share * 100)}%` }} />
          </div>
          <span className="image-row-status">{stages[state.progress.stage].label(format)}</span>
        </div>
      )}
      {state.kind === 'done' && (
        <div className="image-row-result">
          <span className="sizes">
            {formatSize(file.size)} → <span className="sizes-after">{formatSize(state.output.blob.size)}</span>
          </span>
          <Change before={file.size} after={state.output.blob.size} />
          <a className="icon-button" href={state.output.url} download={downloadName} aria-label={`Télécharger ${downloadName ?? ''}`}>
            <DownloadIcon />
          </a>
        </div>
      )}
      {state.kind === 'error' && (
        <div className="image-row-error">
          <p className="error-message">
            <WarningIcon />
            {state.error.message}
          </p>
          {state.error.kind === 'memory' && !item.reduced && (
            <button type="button" className="button button--small" onClick={() => { onRelaunch(true); }}>
              Réessayer en réduisant
            </button>
          )}
        </div>
      )}
      {state.kind === 'cancelled' && (
        <div className="image-row-cancelled">
          <span className="image-row-status">Annulée</span>
          <button type="button" className="button button--small" onClick={() => { onRelaunch(false); }}>
            Relancer
          </button>
        </div>
      )}
    </li>
  );
}

export function Change({ before, after }: { before: number; after: number }) {
  return <span className={after < before ? 'change' : 'change change--loss'}>{formatChange(before, after)}</span>;
}

/** Dimensions avant → après dès qu'elles sont connues ; sinon, le type et le poids du fichier. */
function describe({ file, state }: Item): string {
  const sizes = sizesOf(state);
  if (!sizes) {
    const dot = file.name.lastIndexOf('.');
    const extension = dot > 0 ? file.name.slice(dot + 1).toUpperCase() : (file.type || 'Fichier');
    return `${extension} · ${formatSize(file.size)}`;
  }
  const { source, output } = sizes;
  const same = source.width === output.width && source.height === output.height;
  return same ? formatDimensions(source) : `${formatDimensions(source)} → ${formatDimensions(output)}`;
}

function sizesOf(state: Item['state']): { source: Size; output: Size } | undefined {
  if (state.kind === 'done') return { source: state.output.source, output: state.output.size };
  if (state.kind === 'working' && state.progress.stage !== 'decode') return state.progress;
  return undefined;
}
