import type { ProcessOptions, ProcessResult } from './pipeline.ts';
import type { WorkerRequest, WorkerResponse } from './worker.ts';

interface Pending {
  resolve: (result: ProcessResult) => void;
  reject: (error: Error) => void;
}

const pending = new Map<number, Pending>();
let nextId = 0;
let worker: Worker | undefined;

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  worker.addEventListener('message', (event: MessageEvent<WorkerResponse>) => {
    const response = event.data;
    const request = pending.get(response.id);
    if (!request) return;
    pending.delete(response.id);
    if (response.ok) request.resolve(response.result);
    else request.reject(new Error(response.message));
  });
  // Le worker n'a pas pu démarrer (script introuvable, CSP), a planté, ou sa réponse n'a pas pu être
  // désérialisée : on ne sait plus à quelle demande elle répondait, et aucune autre réponse ne viendra.
  // On rejette les demandes en cours et le prochain appel repartira d'un worker neuf.
  function abandon() {
    for (const request of pending.values()) request.reject(new Error('Le traitement s’est interrompu'));
    pending.clear();
    worker?.terminate();
    worker = undefined;
  }
  worker.addEventListener('error', abandon);
  worker.addEventListener('messageerror', abandon);
  return worker;
}

/** Traite l'image hors du fil principal : l'interface reste fluide pendant l'encodage. */
export function processInWorker(file: Blob, options: ProcessOptions): Promise<ProcessResult> {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ id, file, options } satisfies WorkerRequest);
  });
}
