/**
 * Décode avec le navigateur, orientation EXIF appliquée : une fois les métadonnées retirées par le
 * réencodage, une photo de téléphone ressortirait sinon couchée. C'est le comportement par défaut
 * des navigateurs récents ; l'option explicite le garantit aussi sur les plus anciens.
 * `background` remplit la transparence, pour les formats de sortie qui n'en ont pas.
 */
export async function decode(file: Blob, background?: string): Promise<ImageData> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const { width, height } = bitmap;
    const context = new OffscreenCanvas(width, height).getContext('2d');
    if (!context) throw new Error('Contexte 2D indisponible');
    if (background) {
      context.fillStyle = background;
      context.fillRect(0, 0, width, height);
    }
    context.drawImage(bitmap, 0, 0);
    return context.getImageData(0, 0, width, height);
  } finally {
    bitmap.close();
  }
}
