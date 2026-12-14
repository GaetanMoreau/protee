import { useEffect, useRef, useState } from 'react';

/** Nombre de fichiers survolant la page (0 si le navigateur ne le dit pas), ou undefined hors survol. */
export type DragState = number | undefined;

function carriesFiles(event: DragEvent): boolean {
  return event.dataTransfer?.types.includes('Files') ?? false;
}

/**
 * Dépôt de fichiers n'importe où sur la page. dragenter et dragleave se succèdent à chaque élément
 * traversé : un compteur dit quand le survol quitte vraiment la page.
 */
export function useFileDrop(onFiles: (files: FileList) => void): DragState {
  const [dragging, setDragging] = useState<DragState>();
  const depth = useRef(0);
  const latest = useRef(onFiles);
  useEffect(() => { latest.current = onFiles; });

  useEffect(() => {
    function enter(event: DragEvent) {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      depth.current++;
      const items = [...(event.dataTransfer?.items ?? [])];
      setDragging(items.filter((item) => item.kind === 'file').length);
    }
    function over(event: DragEvent) {
      if (carriesFiles(event)) event.preventDefault();
    }
    function leave(event: DragEvent) {
      if (!carriesFiles(event)) return;
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) setDragging(undefined);
    }
    function drop(event: DragEvent) {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      depth.current = 0;
      setDragging(undefined);
      if (event.dataTransfer?.files.length) latest.current(event.dataTransfer.files);
    }
    document.addEventListener('dragenter', enter);
    document.addEventListener('dragover', over);
    document.addEventListener('dragleave', leave);
    document.addEventListener('drop', drop);
    return () => {
      document.removeEventListener('dragenter', enter);
      document.removeEventListener('dragover', over);
      document.removeEventListener('dragleave', leave);
      document.removeEventListener('drop', drop);
    };
  }, []);

  return dragging;
}
