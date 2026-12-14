import { useEffect, useId, useState, type SubmitEvent } from 'react';
import { processInWorker } from './processing/client.ts';
import { acceptedInputTypes, outputFormats, outputName, type OutputFormat } from './processing/formats.ts';
import { Header } from './Header.tsx';
import './styles/app.css';

type Status =
  | { kind: 'idle' }
  | { kind: 'working' }
  | { kind: 'done'; url: string; name: string; size: number; width: number; height: number }
  | { kind: 'error'; message: string };

const kilobytes = new Intl.NumberFormat('fr-FR', { style: 'unit', unit: 'kilobyte', maximumFractionDigits: 1 });

function formatSize(bytes: number): string {
  return kilobytes.format(bytes / 1000);
}

function optionalNumber(value: FormDataEntryValue | null): number | undefined {
  return typeof value === 'string' && value !== '' ? Number(value) : undefined;
}

export function App() {
  const [file, setFile] = useState<File>();
  const [format, setFormat] = useState<OutputFormat>('webp');
  const [quality, setQuality] = useState(75);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const qualityHint = useId();

  const resultUrl = status.kind === 'done' ? status.url : undefined;
  useEffect(() => {
    if (resultUrl) return () => { URL.revokeObjectURL(resultUrl); };
  }, [resultUrl]);

  function choose(chosen: File | undefined) {
    setFile(chosen);
    setStatus({ kind: 'idle' });
  }

  // Dépôt n'importe où sur la page ; au clavier, le champ de fichier reste le chemin principal.
  useEffect(() => {
    function allowDrop(event: DragEvent) {
      event.preventDefault();
    }
    function handleDrop(event: DragEvent) {
      event.preventDefault();
      choose(event.dataTransfer?.files[0]);
    }
    document.addEventListener('dragover', allowDrop);
    document.addEventListener('drop', handleDrop);
    return () => {
      document.removeEventListener('dragover', allowDrop);
      document.removeEventListener('drop', handleDrop);
    };
  }, []);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;
    const fields = new FormData(event.currentTarget);
    setStatus({ kind: 'working' });
    try {
      const result = await processInWorker(file, {
        format,
        quality,
        maxWidth: optionalNumber(fields.get('maxWidth')),
        maxHeight: optionalNumber(fields.get('maxHeight')),
      });
      const blob = new Blob([result.data], { type: outputFormats[format].mimeType });
      setStatus({
        kind: 'done',
        url: URL.createObjectURL(blob),
        name: outputName(file.name, format),
        size: blob.size,
        width: result.width,
        height: result.height,
      });
    } catch (error) {
      setStatus({ kind: 'error', message: error instanceof Error ? error.message : String(error) });
    }
  }

  const lossy = outputFormats[format].lossy;

  return (
    <>
      <Header />
      <main className="page">
        <form onSubmit={(event) => void handleSubmit(event)}>
          <p>
            <label>
              Image (ou glissez-la sur la page)
              <input
                type="file"
                name="file"
                accept={acceptedInputTypes.join(',')}
                onChange={(event) => { choose(event.currentTarget.files?.[0]); }}
              />
            </label>
          </p>
          {file && <p>Fichier choisi : {file.name} ({formatSize(file.size)})</p>}

          <p>
            <label>
              Format de sortie
              <select value={format} onChange={(event) => { setFormat(event.currentTarget.value as OutputFormat); }}>
                {Object.entries(outputFormats).map(([value, { label }]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </p>

          <p>
            <label>
              Qualité
              <input
                type="range"
                min={1}
                max={100}
                value={quality}
                disabled={!lossy}
                aria-describedby={lossy ? undefined : qualityHint}
                onChange={(event) => { setQuality(event.currentTarget.valueAsNumber); }}
              />
            </label>
            {/* Affichage visuel seulement : le curseur annonce déjà sa valeur aux lecteurs d'écran. */}
            <span className="number" aria-hidden="true">{quality}</span>
            {!lossy && <span id={qualityHint}> Sans objet : le PNG est sans perte.</span>}
          </p>

          <fieldset>
            <legend>Taille maximale, en pixels (proportions gardées)</legend>
            <label>
              Largeur
              <input type="number" name="maxWidth" min={1} step={1} />
            </label>
            <label>
              Hauteur
              <input type="number" name="maxHeight" min={1} step={1} />
            </label>
          </fieldset>

          <button type="submit" className="button button--primary" disabled={!file || status.kind === 'working'}>
            Convertir
          </button>
        </form>

        <p role="status">
          {status.kind === 'working' && 'Conversion en cours…'}
          {status.kind === 'done' &&
            `Terminé : ${String(status.width)} × ${String(status.height)} px, ${formatSize(status.size)}.`}
        </p>
        {status.kind === 'error' && <p role="alert">La conversion a échoué : {status.message}</p>}
        {status.kind === 'done' && (
          <p>
            <a href={status.url} download={status.name}>
              Télécharger {status.name}
            </a>
          </p>
        )}
      </main>
    </>
  );
}
