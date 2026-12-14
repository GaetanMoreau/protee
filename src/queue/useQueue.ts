import { useEffect, useState, useSyncExternalStore } from 'react';
import { Queue, type Item, type Settings } from './queue.ts';

// Un curseur ou un nombre en cours de saisie change à chaque pas : on attend qu'il se pose.
const settleDelay = 300;

/** File d'attente des images, relancée quand les réglages ne bougent plus. */
export function useQueue(settings: Settings): [readonly Item[], Queue] {
  const [queue] = useState(() => new Queue(settings));
  const items = useSyncExternalStore(queue.subscribe, queue.getSnapshot);
  useEffect(() => {
    const timer = setTimeout(() => { queue.setSettings(settings); }, settleDelay);
    return () => { clearTimeout(timer); };
  }, [queue, settings]);
  return [items, queue];
}
