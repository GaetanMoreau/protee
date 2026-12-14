import { processImage, type ProcessOptions, type ProcessResult, type Progress } from './pipeline.ts';

export interface WorkerRequest {
  file: Blob;
  options: ProcessOptions;
}

/**
 * memory : l'image dépasse ce que le navigateur peut allouer ; unreadable : fichier abîmé ou mal
 * nommé ; offline : l'encodeur, jamais téléchargé, ne peut pas l'être sans connexion.
 */
export type ErrorKind = 'memory' | 'unreadable' | 'offline' | 'other';

export type WorkerResponse =
  | { type: 'progress'; progress: Progress }
  | { type: 'done'; result: ProcessResult }
  | { type: 'error'; kind: ErrorKind; message: string };

function errorKind(error: unknown): ErrorKind {
  if (error instanceof RangeError) return 'memory';
  if (error instanceof Error && /memory|OOM|alloc/i.test(error.message)) return 'memory';
  // createImageBitmap rejette ainsi un fichier qu'il ne sait pas décoder.
  if (error instanceof DOMException && error.name === 'InvalidStateError') return 'unreadable';
  // Le reste du traitement n'a besoin d'aucune requête : hors ligne, c'est le chargement de l'encodeur qui a échoué.
  if (!navigator.onLine) return 'offline';
  return 'other';
}

function reply(response: WorkerResponse, transfer: Transferable[] = []) {
  postMessage(response, { transfer });
}

addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  const { file, options } = event.data;
  processImage(file, options, (progress) => { reply({ type: 'progress', progress }); }).then(
    (result) => { reply({ type: 'done', result }, [result.data]); },
    (error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      reply({ type: 'error', kind: errorKind(error), message });
    },
  );
});
