import { useId, type ReactNode } from 'react';
import { outputFormats, type OutputFormat } from '../processing/formats.ts';
import type { Settings } from '../queue/queue.ts';

interface Props {
  settings: Settings;
  onChange: (settings: Settings) => void;
  /** Désactive tous les champs, comme les réglages communs vus depuis une image. */
  disabled?: boolean;
  legend?: ReactNode;
}

/** Format, qualité, taille maximale et métadonnées : les mêmes champs pour le lot et pour une image. */
export function SettingsFields({ settings, onChange, disabled = false, legend }: Props) {
  const id = useId();
  const change = (patch: Partial<Settings>) => { onChange({ ...settings, ...patch }); };
  const { label, lossy, metadata, threads } = outputFormats[settings.format];

  return (
    <fieldset className="settings-fields" disabled={disabled}>
      {legend && <legend className="field-label">{legend}</legend>}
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
      {threads && !crossOriginIsolated && (
        <p className="notice notice--soft">Encodage {label} plus lent : la page n’a pas pu activer le multicœur.</p>
      )}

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
    </fieldset>
  );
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
