import { describe, expect, it } from 'vitest';
import { processInWorker } from './client.ts';
import { decode } from './decode.ts';
import { outputFormats, type OutputFormat } from './formats.ts';
import { processImage } from './pipeline.ts';
import avifUrl from './fixtures/source.avif?url';
import gifUrl from './fixtures/source.gif?url';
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
  return decode(new Blob([data], { type: outputFormats[format].mimeType }));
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

describe('processInWorker', () => {
  it('traite l’image dans un worker', async () => {
    const result = await processInWorker(await load(pngUrl), { format: 'webp', quality: 75, maxHeight: 8 });
    expect([result.width, result.height]).toEqual([16, 8]);
    expect(signatures.webp(new Uint8Array(result.data))).toBe(true);
  });

  it('rejette un fichier qui n’est pas une image', async () => {
    const notAnImage = new Blob(['bonjour'], { type: 'text/plain' });
    await expect(processInWorker(notAnImage, { format: 'webp', quality: 75 })).rejects.toThrow();
  });
});
