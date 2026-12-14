import { useEffect, useState, useSyncExternalStore } from 'react';
import avif from '@jsquash/avif/codec/enc/avif_enc.wasm?url';
import avifThreads from '@jsquash/avif/codec/enc/avif_enc_mt.wasm?url';
import jpeg from '@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm?url';
import pngThreads from '@jsquash/oxipng/codec/pkg-parallel/squoosh_oxipng_bg.wasm?url';
import png from '@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm?url';
import webp from '@jsquash/webp/codec/enc/webp_enc.wasm?url';
import webpSimd from '@jsquash/webp/codec/enc/webp_enc_simd.wasm?url';
import heic from 'libheif-js/libheif-wasm/libheif.wasm?url';
import { encoderCache } from './encoderCache.ts';
import type { OutputFormat } from './processing/formats.ts';

/** Modules téléchargés au premier usage : un encodeur par format de sortie, et le lecteur HEIC. */
export type OfflineModule = OutputFormat | 'heic';

// Les mêmes fichiers que ceux que chargent les modules : Vite leur donne le même nom haché.
// Chaque navigateur n'utilise qu'une des variantes (multicœur, SIMD) ; n'importe laquelle en cache suffit.
const moduleFiles: Record<OfflineModule, string[]> = {
  avif: [avif, avifThreads],
  webp: [webp, webpSimd],
  jpeg: [jpeg],
  png: [png, pngThreads],
  heic: [heic],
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

/** Modules gardés sur cet appareil ; relu à chaque passage hors ligne. */
export function useCachedModules(online: boolean): ReadonlySet<OfflineModule> | undefined {
  const [cached, setCached] = useState<ReadonlySet<OfflineModule>>();
  useEffect(() => {
    if (online) return;
    let current = true;
    void cachedModules().then((modules) => {
      if (current) setCached(modules);
    });
    return () => { current = false; };
  }, [online]);
  return cached;
}

async function cachedModules(): Promise<ReadonlySet<OfflineModule>> {
  if (!('caches' in globalThis) || !(await caches.has(encoderCache))) return new Set();
  const cache = await caches.open(encoderCache);
  const paths = new Set((await cache.keys()).map((request) => new URL(request.url).pathname));
  const modules = Object.keys(moduleFiles) as OfflineModule[];
  return new Set(modules.filter((module) => moduleFiles[module].some((url) => paths.has(new URL(url, location.href).pathname))));
}
