import { fitWithin, type Size } from './dimensions.ts';
import { heicSniffBytes, isHeic } from './heif.ts';

export interface DecodeOptions {
  /** Remplit la transparence, pour les formats de sortie qui n'en ont pas. */
  background?: string | undefined;
  /** Réduit l'image dès le décodage si elle compte plus de pixels : pour celles qui saturent la mémoire. */
  maxPixels?: number | undefined;
}

/**
 * Décode avec le navigateur, orientation EXIF appliquée : une fois les métadonnées retirées par le
 * réencodage, une photo de téléphone ressortirait sinon couchée. C'est le comportement par défaut
 * des navigateurs récents ; l'option explicite le garantit aussi sur les plus anciens.
 */
export interface Decoded {
  image: ImageData;
  /** Dimensions de l'image d'origine, avant une éventuelle réduction (maxPixels). */
  source: Size;
  /** Le navigateur sait afficher l'original ; sinon (HEIC hors Safari), il lui faut un aperçu. */
  displayable: boolean;
}

export async function decode(file: Blob, { background, maxPixels = Infinity }: DecodeOptions = {}): Promise<Decoded> {
  const { bitmap, displayable } = await bitmapOf(file);
  try {
    const scale = Math.sqrt(maxPixels / (bitmap.width * bitmap.height));
    const { width, height } = fitWithin(bitmap, { maxWidth: bitmap.width * scale });
    // Une toile trop grande pour le navigateur n'a pas de contexte : c'est un manque de mémoire.
    const context = new OffscreenCanvas(width, height).getContext('2d');
    if (!context) throw new RangeError('Toile trop grande pour ce navigateur');
    if (background) {
      context.fillStyle = background;
      context.fillRect(0, 0, width, height);
    }
    context.drawImage(bitmap, 0, 0, width, height);
    const source = { width: bitmap.width, height: bitmap.height };
    return { image: context.getImageData(0, 0, width, height), source, displayable };
  } finally {
    bitmap.close();
  }
}

/** Safari lit le HEIC lui-même ; ailleurs, repli sur libheif, téléchargé au premier HEIC. */
async function bitmapOf(file: Blob): Promise<{ bitmap: ImageBitmap; displayable: boolean }> {
  try {
    return { bitmap: await createImageBitmap(file, { imageOrientation: 'from-image' }), displayable: true };
  } catch (error) {
    if (!isHeic(new Uint8Array(await file.slice(0, heicSniffBytes).arrayBuffer()))) throw error;
    const { decodeHeic } = await import('./heicDecoder.ts');
    return { bitmap: await createImageBitmap(await decodeHeic(file)), displayable: false };
  }
}
