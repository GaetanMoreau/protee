import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { formatSize } from '../format.ts';
import { outputFormats } from '../processing/formats.ts';
import { settingsFor, shownOutput, type Item, type Settings } from '../queue/queue.ts';
import { useElementSize } from '../useElementSize.ts';
import { describeState } from './status.ts';
import '../styles/comparison.css';

type Mode = 'slider' | 'sides';

const modes: Record<Mode, string> = { slider: 'Curseur', sides: 'Côte à côte' };
const zoomSteps = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 8];
const inputLabels: Record<string, string> = {
  'image/jpeg': 'JPEG',
  'image/png': 'PNG',
  'image/webp': 'WebP',
  'image/avif': 'AVIF',
  'image/gif': 'GIF',
};

interface Props {
  item: Item;
  /** Réglages communs : ceux de l'image, si elle n'a pas les siens. */
  settings: Settings;
}

/** Avant/après d'une image : curseur de séparation ou côte à côte, au même zoom. */
export function Comparison({ item, settings }: Props) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [mode, setMode] = useState<Mode>('slider');
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  const [split, setSplit] = useState(50);
  const [measure, available] = useElementSize();
  const panes = useRef<(HTMLDivElement | null)[]>([]);
  const { file, state } = item;

  // Arrivée sur la vue : le lecteur d'écran annonce l'image comparée.
  useEffect(() => { heading.current?.focus(); }, []);

  const output = shownOutput(state);
  const status = state.kind === 'done' ? undefined : describeState(item, settingsFor(item, settings).format);
  const fit = output && available ? Math.min(available.width / output.size.width, available.height / output.size.height) : 1;
  const scale = zoom === 'fit' ? fit : zoom;
  const frame: CSSProperties = output
    ? { width: Math.round(output.size.width * scale), height: Math.round(output.size.height * scale) }
    : {};
  const frameClass = scale > 1 ? 'compare-frame compare-frame--pixelated' : 'compare-frame';
  // Pendant une relance, l'image précédente reste affichée sous l'étape en cours.
  const relaunching = output && status && (
    <p className="compare-status compare-status--floating">{status} · résultat précédent affiché</p>
  );

  function step(direction: 1 | -1) {
    const next = direction > 0 ? zoomSteps.find((s) => s > scale * 1.01) : zoomSteps.findLast((s) => s < scale * 0.99);
    setZoom(next ?? (direction > 0 ? zoomSteps.at(-1) ?? 1 : zoomSteps[0] ?? 1));
  }

  // Côte à côte, les deux vues défilent ensemble.
  function syncScroll(from: number) {
    const source = panes.current[from];
    const target = panes.current[1 - from];
    if (!source || !target) return;
    target.scrollLeft = source.scrollLeft;
    target.scrollTop = source.scrollTop;
  }

  const before = item.preview && (
    <img className="compare-image" src={item.preview} alt={`Avant : ${file.name}`} />
  );
  const beforeLabel = (
    <span className="compare-label">
      <span className="compare-label-word">Avant</span> · {inputLabels[file.type] ?? 'Fichier'} · {formatSize(file.size)}
    </span>
  );
  const after = output && (
    <img className="compare-image compare-image--after" src={output.url} alt={`Après : ${output.name}`} />
  );
  const afterLabel = output && (
    <span className={mode === 'slider' ? 'compare-label compare-label--after' : 'compare-label'}>
      <span className="compare-label-word">Après</span> · {outputFormats[output.settings.format].label} ·{' '}
      {formatSize(output.blob.size)}
    </span>
  );

  return (
    <section className="compare" aria-labelledby={`${id}-title`}>
      <h2 className="visually-hidden" id={`${id}-title`} ref={heading} tabIndex={-1}>
        Comparaison avant/après de {file.name}
      </h2>
      <div className="compare-toolbar">
        <fieldset className="segmented segmented--compact">
          <legend className="visually-hidden">Affichage</legend>
          {(Object.keys(modes) as Mode[]).map((value) => (
            <label key={value} className="segmented-option">
              <input
                type="radio"
                name={`${id}-mode`}
                value={value}
                checked={mode === value}
                onChange={() => { setMode(value); }}
              />
              {modes[value]}
            </label>
          ))}
        </fieldset>
        <div className="zoom" role="group" aria-label="Zoom">
          <button type="button" className="icon-button" aria-label="Dézoomer" onClick={() => { step(-1); }}>
            −
          </button>
          <output className="zoom-value" aria-live="polite">
            {Math.round(scale * 100)} %
          </output>
          <button type="button" className="icon-button" aria-label="Zoomer" onClick={() => { step(1); }}>
            +
          </button>
          <button
            type="button"
            className="button button--small"
            aria-pressed={zoom === 'fit'}
            onClick={() => { setZoom('fit'); }}
          >
            Ajuster
          </button>
        </div>
      </div>

      {!output ? (
        <div className="compare-view">
          <div className="compare-stage">
            <p className="compare-status">{status}</p>
          </div>
        </div>
      ) : mode === 'slider' ? (
        <div className="compare-view">
          {relaunching}
          <div className="compare-stage" ref={measure}>
            <div className={frameClass} style={{ ...frame, '--split': `${String(split)}%` } as CSSProperties}>
              {before}
              {after}
              <div className="compare-divider" />
              <input
                className="compare-range"
                type="range"
                min={0}
                max={100}
                value={split}
                aria-label="Séparation entre avant et après"
                aria-valuetext={`${String(split)} % de l’image d’origine visible`}
                onChange={(event) => { setSplit(event.currentTarget.valueAsNumber); }}
              />
              <span className="compare-handle">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path d="M9 6 3 12l6 6M15 6l6 6-6 6" />
                </svg>
              </span>
              {beforeLabel}
              {afterLabel}
            </div>
          </div>
        </div>
      ) : (
        <div className="compare-view compare-view--sides">
          {relaunching}
          {[before, after].map((image, index) => (
            <div
              key={index}
              className="compare-stage"
              ref={(element) => {
                panes.current[index] = element;
                if (index === 0) measure(element);
              }}
              onScroll={() => { syncScroll(index); }}
            >
              <div className={frameClass} style={frame}>
                {image}
                {index === 0 ? beforeLabel : afterLabel}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
