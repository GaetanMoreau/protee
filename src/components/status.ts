import { outputFormats, type OutputFormat } from '../processing/formats.ts';
import type { Progress } from '../processing/pipeline.ts';
import type { Item } from '../queue/queue.ts';

// Les encodeurs ne disent pas où ils en sont : la barre avance par étape.
const stages: Record<Progress['stage'], { share: number; label: (format: OutputFormat) => string }> = {
  decode: { share: 0.15, label: () => 'Décodage' },
  resize: { share: 0.35, label: () => 'Redimensionnement' },
  encode: { share: 0.6, label: (format) => `Encodage ${outputFormats[format].label}` },
};

export function stageLabel(progress: Progress, format: OutputFormat): string {
  return stages[progress.stage].label(format);
}

/** Part de la barre remplie à cette étape, de 0 à 1. */
export function stageShare(progress: Progress): number {
  return stages[progress.stage].share;
}

/** État d'une image qui n'est pas terminée, en quelques mots. */
export function describeState({ state }: Item, format: OutputFormat): string {
  switch (state.kind) {
    case 'waiting':
      return 'En attente';
    case 'working':
      return stageLabel(state.progress, format);
    case 'error':
      return state.error.message;
    case 'cancelled':
      return 'Annulée';
    case 'done':
      return 'Terminée';
  }
}
