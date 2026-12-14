import { useSyncExternalStore } from 'react';

// L'adresse garde la vue : le bouton Retour du navigateur revient à la liste.
function subscribe(onChange: () => void): () => void {
  addEventListener('hashchange', onChange);
  return () => { removeEventListener('hashchange', onChange); };
}

export function useHash(): string {
  return useSyncExternalStore(subscribe, () => location.hash);
}

export const listHash = '#/';

export function compareHash(id: number): string {
  return `#/comparer/${String(id)}`;
}

export function comparedId(hash: string): number | undefined {
  const match = /^#\/comparer\/(\d+)$/.exec(hash);
  return match ? Number(match[1]) : undefined;
}
