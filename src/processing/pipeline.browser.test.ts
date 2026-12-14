import { describe, expect, it } from 'vitest';
import { processInWorker } from './client.ts';
import { decode } from './decode.ts';
import { readMetadata } from './exif.ts';
import { outputFormats, type OutputFormat } from './formats.ts';
import { processImage } from './pipeline.ts';
import avifUrl from './fixtures/source.avif?url';
import gifUrl from './fixtures/source.gif?url';
import heicUrl from './fixtures/gps.heic?url';
import gpsUrl from './fixtures/gps.jpg?url';
import jpegUrl from './fixtures/source.jpg?url';
import pngUrl from './fixtures/source.png?url';
import rotatedUrl from './fixtures/rotated.jpg?url';
import webpUrl from './fixtures/source.webp?url';

// Toutes les images de test font 32 × 16 : moitié gauche rouge, moitié droite bleue.
const inputs = { jpeg: jpegUrl, png: pngUrl, webp: webpUrl, avif: avifUrl, gif: gifUrl };
const signatures: Record<OutputFormat, (bytes: Uint8Array) => boolean> = {
  jpeg: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  png: (b) => ascii(b, 1, 4) === 'PNG',
  webp: (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP',
  avif: (b) => ascii(b, 4, 8) === 'ftyp' && ascii(b, 8, 12) === 'avif',
};

function ascii(bytes: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...bytes.subarray(start, end));
}

async function load(url: string): Promise<Blob> {
  return (await fetch(url)).blob();
}

async function pixels(data: ArrayBuffer, format: OutputFormat): Promise<ImageData> {
  return (await decode(new Blob([data], { type: outputFormats[format].mimeType }))).image;
}

type Color = 'rouge' | 'bleu' | 'blanc' | 'autre';

function colorAt(image: ImageData, x: number, y: number): Color {
  const i = (y * image.width + x) * 4;
  const [r = 0, g = 0, b = 0] = image.data.subarray(i, i + 3);
  if (r > 200 && g > 200 && b > 200) return 'blanc';
  if (r > 200 && g < 60 && b < 60) return 'rouge';
  if (b > 200 && r < 60 && g < 60) return 'bleu';
  return 'autre';
}

describe('processImage', () => {
  it.each(Object.entries(inputs))('lit une image %s', async (_, url) => {
    const result = await processImage(await load(url), { format: 'png', quality: 75 });
    const image = await pixels(result.data, 'png');
    expect([image.width, image.height]).toEqual([32, 16]);
    expect(colorAt(image, 4, 8)).toBe('rouge');
    expect(colorAt(image, 27, 8)).toBe('bleu');
  });

  it.each(Object.keys(outputFormats) as OutputFormat[])('encode en %s', async (format) => {
    const result = await processImage(await load(pngUrl), { format, quality: 90 });
    expect(signatures[format](new Uint8Array(result.data))).toBe(true);
    const image = await pixels(result.data, format);
    expect([image.width, image.height]).toEqual([32, 16]);
    expect(colorAt(image, 4, 8)).toBe('rouge');
    expect(colorAt(image, 27, 8)).toBe('bleu');
  });

  it('applique l’orientation EXIF', async () => {
    const result = await processImage(await load(rotatedUrl), { format: 'png', quality: 75 });
    const image = await pixels(result.data, 'png');
    expect([result.width, result.height]).toEqual([16, 32]);
    expect([image.width, image.height]).toEqual([16, 32]);
    expect(colorAt(image, 8, 4)).toBe('rouge');
    expect(colorAt(image, 8, 27)).toBe('bleu');
  });

  it('redimensionne en gardant les proportions', async () => {
    const result = await processImage(await load(pngUrl), { format: 'png', quality: 75, maxWidth: 16 });
    const image = await pixels(result.data, 'png');
    expect([result.width, result.height]).toEqual([16, 8]);
    expect([image.width, image.height]).toEqual([16, 8]);
    expect(colorAt(image, 2, 4)).toBe('rouge');
    expect(colorAt(image, 13, 4)).toBe('bleu');
  });

  it('remplit la transparence en blanc pour le JPEG, qui n’a pas de couche alpha', async () => {
    const canvas = new OffscreenCanvas(8, 8);
    canvas.getContext('2d'); // une toile sans contexte ne s'exporte pas ; neuve, elle est entièrement transparente
    const transparent = await canvas.convertToBlob({ type: 'image/png' });
    const result = await processImage(transparent, { format: 'jpeg', quality: 90 });
    expect(colorAt(await pixels(result.data, 'jpeg'), 4, 4)).toBe('blanc');
  });
});

describe('métadonnées', () => {
  // gps.jpg : données TIFF de 140 octets après « Exif\0\0 » ; la valeur de l'orientation (6) est à l'octet 18.
  async function gpsPhoto() {
    const bytes = new Uint8Array(await (await load(gpsUrl)).arrayBuffer());
    const tiff = bytes.subarray(bytes.indexOf(0x49, 20)).subarray(0, 140);
    const upright = tiff.slice();
    upright[18] = 1;
    return { blob: new Blob([bytes]), bytes, tiff, upright };
  }

  function contains(bytes: Uint8Array, part: Uint8Array): boolean {
    return bytes.some((_, i) => part.every((byte, j) => bytes[i + j] === byte));
  }

  it('lit l’EXIF et repère la position GPS', async () => {
    const photo = await gpsPhoto();
    expect(photo.tiff[18]).toBe(6);
    expect(readMetadata(photo.bytes)).toEqual({ exif: photo.upright, gps: true });
    expect(readMetadata(new Uint8Array(await (await load(rotatedUrl)).arrayBuffer()))?.gps).toBe(false);
    expect(readMetadata(new Uint8Array(await (await load(pngUrl)).arrayBuffer()))).toBeUndefined();
  });

  it.each(['jpeg', 'webp', 'png'] as const)('recopie l’EXIF et le GPS en %s, orientation remise à 1', async (format) => {
    const photo = await gpsPhoto();
    const exif = readMetadata(photo.bytes)?.exif;
    const result = await processImage(photo.blob, { format, quality: 90, exif });
    const output = new Uint8Array(result.data);
    expect(signatures[format](output)).toBe(true);
    expect(contains(output, photo.upright)).toBe(true);
    expect(readMetadata(output)?.gps).toBe(true);
    // Le navigateur relit l'image debout : pixels tournés une seule fois.
    const image = await pixels(result.data, format);
    expect([image.width, image.height]).toEqual([16, 32]);
    expect(colorAt(image, 8, 4)).toBe('rouge');
  });

  it.each(Object.keys(outputFormats) as OutputFormat[])('n’écrit aucune métadonnée en %s par défaut', async (format) => {
    const photo = await gpsPhoto();
    const result = await processImage(photo.blob, { format, quality: 90 });
    expect(readMetadata(new Uint8Array(result.data))).toBeUndefined();
    expect(contains(new Uint8Array(result.data), photo.upright.subarray(0, 40))).toBe(false);
  });

  it('n’écrit pas l’EXIF en AVIF, même demandé', async () => {
    const photo = await gpsPhoto();
    const result = await processImage(photo.blob, { format: 'avif', quality: 90, exif: photo.upright });
    expect(contains(new Uint8Array(result.data), photo.upright.subarray(0, 40))).toBe(false);
  });
});

// Chromium ne lit pas le HEIC : ces tests passent par le repli, libheif en WebAssembly.
describe('HEIC', () => {
  it('lit l’image principale, debout (rotation irot), avec un aperçu que le navigateur sait afficher', async () => {
    const result = await processImage(await load(heicUrl), { format: 'png', quality: 75 });
    const image = await pixels(result.data, 'png');
    expect([image.width, image.height]).toEqual([16, 32]);
    expect(colorAt(image, 8, 4)).toBe('rouge');
    expect(colorAt(image, 8, 27)).toBe('bleu');
    if (!result.preview) throw new Error('Aperçu absent');
    const preview = (await decode(result.preview)).image;
    expect([preview.width, preview.height]).toEqual([16, 32]);
    expect(colorAt(preview, 8, 4)).toBe('rouge');
  });

  it('repère la position GPS et recopie l’EXIF, orientation remise à 1', async () => {
    const bytes = new Uint8Array(await (await load(heicUrl)).arrayBuffer());
    const metadata = readMetadata(bytes);
    expect(metadata?.gps).toBe(true);
    const result = await processImage(new Blob([bytes]), { format: 'jpeg', quality: 90, exif: metadata?.exif });
    expect(readMetadata(new Uint8Array(result.data))?.gps).toBe(true);
    // Relue par le navigateur, qui applique l'orientation EXIF : pixels tournés une seule fois.
    const image = await pixels(result.data, 'jpeg');
    expect([image.width, image.height]).toEqual([16, 32]);
    expect(colorAt(image, 8, 4)).toBe('rouge');
  });

  it('ne refait pas l’aperçu d’une image qui en a déjà un', async () => {
    const result = await processImage(await load(heicUrl), { format: 'png', quality: 75, previewReady: true });
    expect(result.preview).toBeUndefined();
  });

  it('n’a pas besoin d’aperçu pour un format que le navigateur affiche', async () => {
    expect((await processImage(await load(jpegUrl), { format: 'png', quality: 75 })).preview).toBeUndefined();
  });
});

describe('réduction au décodage', () => {
  it('réduit une image qui dépasse le nombre de pixels permis, en gardant les proportions', async () => {
    const result = await processImage(await load(pngUrl), { format: 'png', quality: 75, maxPixels: 128 });
    expect(result.source).toEqual({ width: 32, height: 16 });
    expect([result.width, result.height]).toEqual([16, 8]);
  });
});

describe('processInWorker', () => {
  it('traite l’image dans un worker', async () => {
    const result = await processInWorker(await load(pngUrl), { format: 'webp', quality: 75, maxHeight: 8 });
    expect([result.width, result.height]).toEqual([16, 8]);
    expect(signatures.webp(new Uint8Array(result.data))).toBe(true);
  });

  it('rejette un fichier qui n’est pas une image, comme illisible', async () => {
    const notAnImage = new Blob(['bonjour'], { type: 'text/plain' });
    await expect(processInWorker(notAnImage, { format: 'webp', quality: 75 })).rejects.toMatchObject({
      kind: 'unreadable',
    });
  });

  it('annule un traitement en cours ou en attente, sans gêner les autres', async () => {
    const source = await load(pngUrl);
    const controller = new AbortController();
    const stages: string[] = [];
    const cancelled = Array.from({ length: 6 }, () =>
      processInWorker(source, { format: 'avif', quality: 75 }, { signal: controller.signal }),
    );
    const kept = processInWorker(source, { format: 'png', quality: 75 }, { onProgress: (p) => stages.push(p.stage) });
    controller.abort();
    for (const job of cancelled) await expect(job).rejects.toThrow(/abort/i);
    await expect(kept).resolves.toMatchObject({ width: 32, height: 16 });
    expect(stages).toEqual(['decode', 'encode']);
  });
});
