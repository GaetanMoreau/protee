import type { ProcessOptions, ProcessResult, Progress } from './pipeline.ts';
import type { ErrorKind, WorkerRequest, WorkerResponse } from './worker.ts';

export class ProcessingError extends Error {
  readonly kind: ErrorKind;

  constructor(message: string, kind: ErrorKind) {
    super(message);
    this.kind = kind;
  }
}

export interface JobOptions {
  /** Annule le traitement : en attente, il est retiré de la file ; en cours, son worker est arrêté. */
  signal?: AbortSignal | undefined;
  onProgress?: ((progress: Progress) => void) | undefined;
}

interface Task extends JobOptions {
  request: WorkerRequest;
  resolve: (result: ProcessResult) => void;
  reject: (reason: Error) => void;
}

function abortError(signal: AbortSignal): Error {
  return signal.reason instanceof Error ? signal.reason : new DOMException('Traitement annulé', 'AbortError');
}

// AVIF et Oxipng utilisent déjà plusieurs cœurs chacun : au-delà de 4 images à la fois, on gagne
// peu de temps et la mémoire sature (une photo de 24 Mpx décodée occupe près de 100 Mo).
const limit = Math.min(navigator.hardwareConcurrency || 2, 4);
const waiting: Task[] = [];
const idle: Worker[] = [];
let busy = 0;

function next() {
  while (busy < limit) {
    const task = waiting.shift();
    if (!task) return;
    // Annulée pendant la diffusion de l'événement abort, avant que son propre écouteur l'ait retirée.
    if (task.signal?.aborted) {
      task.reject(abortError(task.signal));
      continue;
    }
    busy++;
    run(idle.pop() ?? new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }), task);
  }
}

function run(worker: Worker, task: Task) {
  function finish(reusable: boolean) {
    worker.removeEventListener('message', handleMessage);
    worker.removeEventListener('error', handleCrash);
    worker.removeEventListener('messageerror', handleCrash);
    task.signal?.removeEventListener('abort', handleAbort);
    busy--;
    if (reusable) idle.push(worker);
    else worker.terminate();
    next();
  }
  function handleMessage({ data: response }: MessageEvent<WorkerResponse>) {
    switch (response.type) {
      case 'progress':
        task.onProgress?.(response.progress);
        return;
      case 'done':
        finish(true);
        task.resolve(response.result);
        return;
      case 'error':
        // Un encodeur qui n'a pas pu se charger reste en échec dans ce worker : on repartira d'un neuf.
        finish(response.kind !== 'offline');
        task.reject(new ProcessingError(response.message, response.kind));
    }
  }
  // Le worker n'a pas pu démarrer (script introuvable, CSP), a planté, ou sa réponse n'a pas pu être
  // désérialisée : il ne répondra plus. Le suivant partira d'un worker neuf.
  function handleCrash() {
    finish(false);
    task.reject(new ProcessingError('Le traitement s’est interrompu', 'other'));
  }
  // Un encodeur WebAssembly ne s'interrompt pas : seul l'arrêt du worker libère le cœur tout de suite.
  function handleAbort(this: AbortSignal) {
    finish(false);
    task.reject(abortError(this));
  }
  worker.addEventListener('message', handleMessage);
  worker.addEventListener('error', handleCrash);
  worker.addEventListener('messageerror', handleCrash);
  task.signal?.addEventListener('abort', handleAbort);
  worker.postMessage(task.request);
}

/**
 * Traite l'image hors du fil principal, dans un pool de workers : l'interface reste fluide et
 * plusieurs images avancent en même temps. Au-delà, les demandes attendent leur tour.
 */
export function processInWorker(file: Blob, options: ProcessOptions, job: JobOptions = {}): Promise<ProcessResult> {
  return new Promise((resolve, reject) => {
    const { signal } = job;
    if (signal?.aborted) {
      reject(abortError(signal));
      return;
    }
    const task: Task = { ...job, request: { file, options }, resolve, reject };
    waiting.push(task);
    signal?.addEventListener(
      'abort',
      () => {
        const index = waiting.indexOf(task);
        if (index === -1) return;
        waiting.splice(index, 1);
        reject(abortError(signal));
      },
      { once: true },
    );
    next();
  });
}
