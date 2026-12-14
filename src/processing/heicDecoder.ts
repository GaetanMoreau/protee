import libheif from 'libheif-js/libheif-wasm/libheif.js';
import wasmUrl from 'libheif-js/libheif-wasm/libheif.wasm?url';

/**
 * Lecteur HEIC de repli, pour les navigateurs qui ne savent pas le décoder (tous sauf Safari) :
 * libheif compilé en WebAssembly. Importé seulement au premier HEIC, avec son .wasm de 1,5 Mo.
 */

type Libheif = ReturnType<typeof libheif>;

let loading: Promise<Libheif> | undefined;

function load(): Promise<Libheif> {
  loading ??= (async () => {
    // Ce build compile le .wasm sans aller le chercher lui-même : on le lui donne. Le service worker
    // le garde au premier téléchargement, comme les encodeurs.
    const response = await fetch(wasmUrl);
    if (!response.ok) throw new Error(`Lecteur HEIC indisponible : ${String(response.status)}`);
    const wasmBinary = await response.arrayBuffer();
    return new Promise<Libheif>((resolve, reject) => {
      const instance: Libheif = libheif({
        wasmBinary,
        // Appelé pendant libheif(), avant que `instance` ne soit affectée : on attend la fin de l'appel.
        onRuntimeInitialized: () => { queueMicrotask(() => { resolve(instance); }); },
        onAbort: (reason: unknown) => { reject(new Error(`Lecteur HEIC indisponible : ${String(reason)}`)); },
      });
    });
  })();
  // Un échec (hors ligne, par exemple) ne doit pas empêcher un nouvel essai.
  loading.catch(() => { loading = undefined; });
  return loading;
}

// Ce que renvoient les fonctions de libheif, typées `any` par ses déclarations.
type Handle = Parameters<Libheif['heif_image_handle_release']>[0];
type Image = Parameters<Libheif['heif_image_release']>[0];

interface Channel {
  /** Valeur d'énumération embind : un objet, à comparer par identité. */
  id: unknown;
  width: number;
  height: number;
  stride: number;
  data: Uint8Array;
}

interface DecodedImage {
  image: Image;
  channels: Channel[];
}

/** En cas d'échec, libheif renvoie un objet d'erreur (avec un code) à la place du résultat. */
function failed(result: unknown): boolean {
  return !result || (typeof result === 'object' && 'code' in result);
}

// Même erreur que createImageBitmap devant un fichier qu'il ne sait pas lire : classée « illisible ».
function unreadable(detail: string): DOMException {
  return new DOMException(`HEIC illisible : ${detail}`, 'InvalidStateError');
}

/** Image principale du fichier, en RGBA, rotation et miroir (irot, imir) appliqués. */
export async function decodeHeic(file: Blob): Promise<ImageData> {
  const lib = await load();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const context = lib.heif_context_alloc();
  try {
    const read = lib.heif_context_read_from_memory(context, bytes);
    if (read.code !== lib.heif_error_code.heif_error_Ok) {
      throw unreadable(typeof read.message === 'string' ? read.message : 'conteneur illisible');
    }
    const handle: unknown = lib.heif_js_context_get_primary_image_handle(context);
    if (failed(handle)) throw unreadable('pas d’image principale');
    try {
      const image: unknown = await lib.heif_js_decode_image2(
        handle as Handle,
        lib.heif_colorspace.heif_colorspace_RGB,
        lib.heif_chroma.heif_chroma_interleaved_RGBA,
      );
      if (failed(image)) throw unreadable('décodage impossible');
      const { image: decoded, channels } = image as DecodedImage;
      try {
        const channel = channels.find((candidate) => candidate.id === lib.heif_channel.heif_channel_interleaved);
        if (!channel) throw unreadable('pas de pixels RGBA');
        const { width, height, stride, data } = channel;
        const pixels = new Uint8ClampedArray(width * height * 4);
        // Chaque ligne peut être suivie d'octets de remplissage (stride) : on ne garde que les pixels.
        for (let y = 0; y < height; y++) pixels.set(data.subarray(y * stride, y * stride + width * 4), y * width * 4);
        return new ImageData(pixels, width, height);
      } finally {
        lib.heif_image_release(decoded);
      }
    } finally {
      lib.heif_image_handle_release(handle as Handle);
    }
  } finally {
    lib.heif_context_free(context);
  }
}
