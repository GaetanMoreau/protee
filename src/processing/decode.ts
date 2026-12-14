import { fitWithin, type Size } from './dimensions.ts';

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
}

export async function decode(file: Blob, { background, maxPixels = Infinity }: DecodeOptions = {}): Promise<Decoded> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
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
    return { image: context.getImageData(0, 0, width, height), source: { width: bitmap.width, height: bitmap.height } };
  } finally {
    bitmap.close();
  }
}
