import { beforeAll, describe, expect, it } from 'vitest';
import heicUrl from './fixtures/gps.heic?url';
import avifUrl from './fixtures/source.avif?url';
import pngUrl from './fixtures/source.png?url';
import { heicExif, isHeic } from './heif.ts';

const fixtures: Record<string, Uint8Array> = {};

beforeAll(async () => {
  const urls = { 'gps.heic': heicUrl, 'source.avif': avifUrl, 'source.png': pngUrl };
  for (const [name, url] of Object.entries(urls)) fixtures[name] = new Uint8Array(await (await fetch(url)).arrayBuffer());
});

function fixture(name: string): Uint8Array {
  const bytes = fixtures[name];
  if (!bytes) throw new Error(`Fixture inconnue : ${name}`);
  return bytes;
}

describe('isHeic', () => {
  it('reconnaît un HEIC à ses marques, pas un AVIF, qui est pourtant aussi un HEIF', () => {
    expect(isHeic(fixture('gps.heic'))).toBe(true);
    expect(isHeic(fixture('source.avif'))).toBe(false);
    expect(isHeic(fixture('source.png'))).toBe(false);
  });

  it('se contente du début du fichier', () => {
    expect(isHeic(fixture('gps.heic').subarray(0, 24))).toBe(true);
  });
});

describe('heicExif', () => {
  it('trouve les données TIFF de l’item Exif, après le préfixe « Exif\\0\\0 »', () => {
    const tiff = heicExif(fixture('gps.heic'));
    expect(tiff && String.fromCharCode(...tiff.subarray(0, 4))).toBe('MM\0*');
  });

  it('renvoie undefined pour un fichier tronqué ou sans item Exif', () => {
    expect(heicExif(fixture('gps.heic').subarray(0, 300))).toBeUndefined();
    expect(heicExif(fixture('source.avif'))).toBeUndefined();
  });
});
