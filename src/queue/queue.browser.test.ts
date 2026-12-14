import { describe, expect, it } from 'vitest';
import pngUrl from '../processing/fixtures/source.png?url';
import { Queue, settleDelay, shownOutput, type Item, type Settings } from './queue.ts';

const webp: Settings = { format: 'webp', quality: 80, maxWidth: undefined, maxHeight: undefined, stripMetadata: true };

function until(queue: Queue, test: (item: Item) => boolean): Promise<Item> {
  return new Promise((resolve) => {
    const check = () => {
      const item = queue.getSnapshot()[0];
      if (item && test(item)) {
        unsubscribe();
        resolve(item);
      }
    };
    const unsubscribe = queue.subscribe(check);
    check();
  });
}

async function served(url: string): Promise<boolean> {
  try {
    await fetch(url);
    return true;
  } catch {
    return false;
  }
}

describe('Queue', () => {
  it('garde le résultat précédent pendant une relance, puis le libère', async () => {
    const file = new File([await (await fetch(pngUrl)).blob()], 'source.png', { type: 'image/png' });
    const queue = new Queue(webp);
    queue.add([file], webp);
    const done = await until(queue, (item) => item.state.kind === 'done');
    const first = shownOutput(done.state);

    queue.setOverride(done.id, { ...webp, format: 'png' });
    const relaunching = await until(queue, (item) => item.state.kind !== 'done');
    expect(shownOutput(relaunching.state)).toBe(first);
    expect(first && (await served(first.url))).toBe(true);

    const redone = await until(queue, (item) => item.state.kind === 'done');
    expect(shownOutput(redone.state)?.settings.format).toBe('png');
    expect(first && (await served(first.url))).toBe(false);
    queue.clear();
  }, settleDelay + 10_000);
});
