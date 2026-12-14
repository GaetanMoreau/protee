import { plural } from '../format.ts';
import type { DragState } from '../useFileDrop.ts';
import { DownloadIcon } from './icons.tsx';

/** Calque du survol : purement visuel, la liste annonce ensuite les images ajoutées. */
export function DropOverlay({ count }: { count: Exclude<DragState, undefined> }) {
  return (
    <div className="drop-overlay" aria-hidden="true">
      <div className="drop-overlay-frame">
        <DownloadIcon />
        <span className="drop-overlay-title">Déposez pour ajouter</span>
        <span className="drop-overlay-hint">
          {count > 0 && `${plural(count, 'fichier', 'fichiers')} · `}N’importe où sur la page
        </span>
      </div>
    </div>
  );
}
