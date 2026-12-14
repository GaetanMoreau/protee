import { processImage, type ProcessOptions, type ProcessResult } from './pipeline.ts';

export interface WorkerRequest {
  id: number;
  file: Blob;
  options: ProcessOptions;
}

export type WorkerResponse = { id: number } & (
  | { ok: true; result: ProcessResult }
  | { ok: false; message: string }
);

addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  const { id, file, options } = event.data;
  processImage(file, options).then(
    (result) => {
      postMessage({ id, ok: true, result } satisfies WorkerResponse, { transfer: [result.data] });
    },
    (error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      postMessage({ id, ok: false, message } satisfies WorkerResponse);
    },
  );
});
