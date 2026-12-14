import { useEffect, useState, useSyncExternalStore } from 'react';
import avif from '@jsquash/avif/codec/enc/avif_enc.wasm?url';
import avifThreads from '@jsquash/avif/codec/enc/avif_enc_mt.wasm?url';
import jpeg from '@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm?url';
import pngThreads from '@jsquash/oxipng/codec/pkg-parallel/squoosh_oxipng_bg.wasm?url';
import png from '@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm?url';
import webp from '@jsquash/webp/codec/enc/webp_enc.wasm?url';
import webpSimd from '@jsquash/webp/codec/enc/webp_enc_simd.wasm?url';
import { encoderCache } from './encoderCache.ts';
import { outputFormats, type OutputFormat } from './processing/formats.ts';

// Les mêmes fichiers que ceux que chargent les encodeurs : Vite leur donne le même nom haché.
// Chaque navigateur n'utilise qu'une des variantes (multicœur, SIMD) ; n'importe laquelle en cache suffit.
const encoderFiles: Record<OutputFormat, string[]> = {
  avif: [avif, avifThreads],
  webp: [webp, webpSimd],
  jpeg: [jpeg],
  png: [png, pngThreads],
};

function subscribe(listener: () => void) {
  addEventListener('online', listener);
  addEventListener('offline', listener);
  return () => {
    removeEventListener('online', listener);
    removeEventListener('offline', listener);
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, () => navigator.onLine);
}

/** Formats dont l'encodeur est gardé sur cet ordinateur ; relu à chaque passage hors ligne. */
export function useCachedFormats(online: boolean): ReadonlySet<OutputFormat> | undefined {
  const [cached, setCached] = useState<ReadonlySet<OutputFormat>>();
  useEffect(() => {
    if (online) return;
    let current = true;
    void cachedFormats().then((formats) => {
      if (current) setCached(formats);
    });
    return () => { current = false; };
  }, [online]);
  return cached;
}

async function cachedFormats(): Promise<ReadonlySet<OutputFormat>> {
  if (!('caches' in globalThis) || !(await caches.has(encoderCache))) return new Set();
  const cache = await caches.open(encoderCache);
  const paths = new Set((await cache.keys()).map((request) => new URL(request.url).pathname));
  const formats = Object.keys(outputFormats) as OutputFormat[];
  return new Set(formats.filter((format) => encoderFiles[format].some((url) => paths.has(new URL(url, location.href).pathname))));
}
