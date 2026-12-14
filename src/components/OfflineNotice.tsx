import type { OfflineModule } from '../offline.ts';
import { outputFormats, type OutputFormat } from '../processing/formats.ts';
import '../styles/offline.css';

interface Props {
  /** Modules gardés sur cet appareil ; undefined tant que le cache n'est pas lu. */
  cached: ReadonlySet<OfflineModule> | undefined;
}

const labels: Record<OfflineModule, string> = {
  ...(Object.fromEntries(Object.entries(outputFormats).map(([format, { label }]) => [format, label])) as Record<OutputFormat, string>),
  heic: 'Lecture HEIC',
};

/** Hors ligne, liste vide : ce qui marche sans connexion, format par format. */
export function OfflineNotice({ cached }: Props) {
  return (
    <section className="offline" aria-labelledby="offline-title">
      <h2 className="offline-title" id="offline-title">
        Pas de connexion, pas de problème.
      </h2>
      <p className="offline-text">
        Les encodeurs déjà utilisés sont gardés sur cet appareil, comme le lecteur HEIC après une première photo
        HEIC. Un format jamais choisi doit être téléchargé une fois, en ligne, avant de servir hors ligne.
      </p>
      {cached && (
        <ul className="offline-formats" aria-label="Formats hors ligne">
          {(Object.entries(labels) as [OfflineModule, string][]).map(([module, label]) =>
            cached.has(module) ? (
              <li key={module} className="tag">
                {label} ✓ disponible
              </li>
            ) : (
              <li key={module} className="tag tag--muted">
                {label} · à télécharger en ligne
              </li>
            ),
          )}
        </ul>
      )}
    </section>
  );
}
