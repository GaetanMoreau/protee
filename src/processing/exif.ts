import type { Size } from './dimensions.ts';
import type { OutputFormat } from './formats.ts';

/** Bloc EXIF d'une photo, prêt à recopier, et présence d'une position GPS. */
export interface PhotoMetadata {
  /** Données TIFF, orientation remise à 1 : les pixels produits sont déjà tournés. */
  exif: Uint8Array;
  gps: boolean;
}

const exifPrefix = 'Exif\0\0';
const tags = { orientation: 0x0112, gpsInfo: 0x8825, gpsLatitude: 0x0002, gpsLongitude: 0x0004 };

/** Lit l'EXIF d'un JPEG, d'un PNG ou d'un WebP. Absent ou illisible : undefined. */
export function readMetadata(bytes: Uint8Array): PhotoMetadata | undefined {
  const tiff = findExif(bytes);
  if (!tiff) return undefined;
  try {
    const exif = tiff.slice();
    const reader = new TiffReader(exif);
    const ifd0 = reader.u32(4);
    const orientation = reader.entry(ifd0, tags.orientation);
    if (orientation !== undefined) reader.view.setUint16(orientation + 8, 1, reader.little);
    const gpsEntry = reader.entry(ifd0, tags.gpsInfo);
    const gpsIfd = gpsEntry === undefined ? undefined : reader.u32(gpsEntry + 8);
    // Beaucoup d'appareils écrivent un bloc GPS vide : seule une latitude ou une longitude compte.
    const gps =
      gpsIfd !== undefined &&
      (reader.entry(gpsIfd, tags.gpsLatitude) !== undefined || reader.entry(gpsIfd, tags.gpsLongitude) !== undefined);
    return { exif, gps };
  } catch {
    return undefined;
  }
}

/** Ajoute le bloc EXIF au fichier produit. L'AVIF n'est pas pris en charge (voir formats.ts). */
export function embedExif(data: Uint8Array, format: OutputFormat, exif: Uint8Array, size: Size): Uint8Array {
  switch (format) {
    case 'jpeg':
      return jpegWithExif(data, exif);
    case 'png':
      return pngWithExif(data, exif);
    case 'webp':
      return webpWithExif(data, exif, size);
    case 'avif':
      throw new Error('L’AVIF ne garde pas les métadonnées');
  }
}

class TiffReader {
  readonly view: DataView;
  readonly little: boolean;

  constructor(tiff: Uint8Array) {
    this.view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
    const order = ascii(tiff, 0, 2);
    if (order !== 'II' && order !== 'MM') throw new Error('En-tête TIFF invalide');
    this.little = order === 'II';
  }

  u16(offset: number): number {
    return this.view.getUint16(offset, this.little);
  }

  u32(offset: number): number {
    return this.view.getUint32(offset, this.little);
  }

  /** Position de l'entrée `tag` dans le répertoire (IFD) qui commence à `ifd`. */
  entry(ifd: number, tag: number): number | undefined {
    const count = this.u16(ifd);
    for (let i = 0; i < count; i++) {
      const entry = ifd + 2 + i * 12;
      if (this.u16(entry) === tag) return entry;
    }
    return undefined;
  }
}

function findExif(bytes: Uint8Array): Uint8Array | undefined {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    const app1 = jpegSegments(bytes).find((s) => s.marker === 0xe1 && ascii(s.data, 0, 6) === exifPrefix);
    return app1?.data.subarray(6);
  }
  if (ascii(bytes, 1, 4) === 'PNG') return pngChunks(bytes).find((c) => c.type === 'eXIf')?.data;
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP') {
    const data = webpChunks(bytes).find((c) => c.type === 'EXIF')?.data;
    // Certains logiciels gardent le préfixe du JPEG dans le bloc WebP.
    return data && ascii(data, 0, 6) === exifPrefix ? data.subarray(6) : data;
  }
  return undefined;
}

interface Segment {
  marker: number;
  /** Position du marqueur dans le fichier. */
  start: number;
  data: Uint8Array;
}

/** Segments d'en-tête d'un JPEG, jusqu'au début des données compressées. */
function jpegSegments(bytes: Uint8Array): Segment[] {
  const segments: Segment[] = [];
  const view = dataView(bytes);
  let offset = 2;
  while (offset + 4 <= bytes.length && bytes[offset] === 0xff) {
    const marker = bytes[offset + 1] ?? 0;
    if (marker === 0xda || marker === 0xd9) break;
    const length = view.getUint16(offset + 2);
    segments.push({ marker, start: offset, data: bytes.subarray(offset + 4, offset + 2 + length) });
    offset += 2 + length;
  }
  return segments;
}

interface Chunk {
  type: string;
  start: number;
  data: Uint8Array;
}

function pngChunks(bytes: Uint8Array): Chunk[] {
  const chunks: Chunk[] = [];
  const view = dataView(bytes);
  for (let offset = 8; offset + 12 <= bytes.length; ) {
    const length = view.getUint32(offset);
    const type = ascii(bytes, offset + 4, offset + 8);
    chunks.push({ type, start: offset, data: bytes.subarray(offset + 8, offset + 8 + length) });
    if (type === 'IEND') break;
    offset += 12 + length;
  }
  return chunks;
}

function webpChunks(bytes: Uint8Array): Chunk[] {
  const chunks: Chunk[] = [];
  const view = dataView(bytes);
  for (let offset = 12; offset + 8 <= bytes.length; ) {
    const length = view.getUint32(offset + 4, true);
    chunks.push({ type: ascii(bytes, offset, offset + 4), start: offset, data: bytes.subarray(offset + 8, offset + 8 + length) });
    offset += 8 + length + (length % 2);
  }
  return chunks;
}

function jpegWithExif(data: Uint8Array, exif: Uint8Array): Uint8Array {
  const length = 2 + exifPrefix.length + exif.length;
  if (length > 0xffff) throw new Error('Métadonnées trop volumineuses pour un JPEG');
  // Après l'en-tête JFIF s'il y en a un : il doit rester le premier segment.
  const first = jpegSegments(data)[0];
  const at = first?.marker === 0xe0 ? first.start + 4 + first.data.length : 2;
  const header = new Uint8Array(4);
  dataView(header).setUint16(0, 0xffe1);
  dataView(header).setUint16(2, length);
  return concat(data.subarray(0, at), header, encodeAscii(exifPrefix), exif, data.subarray(at));
}

function pngWithExif(data: Uint8Array, exif: Uint8Array): Uint8Array {
  const idat = pngChunks(data).find((c) => c.type === 'IDAT');
  if (!idat) throw new Error('PNG sans données d’image');
  const body = concat(encodeAscii('eXIf'), exif);
  const chunk = new Uint8Array(12 + exif.length);
  const view = dataView(chunk);
  view.setUint32(0, exif.length);
  chunk.set(body, 4);
  view.setUint32(8 + exif.length, crc32(body));
  return concat(data.subarray(0, idat.start), chunk, data.subarray(idat.start));
}

function webpWithExif(data: Uint8Array, exif: Uint8Array, size: Size): Uint8Array {
  const flagExif = 0x08;
  const flagAlpha = 0x10;
  const body = data.slice(12);
  let vp8x = new Uint8Array();
  if (ascii(body, 0, 4) === 'VP8X') {
    body[8] = (body[8] ?? 0) | flagExif;
  } else {
    // Format simple : passage au format étendu, dont l'en-tête VP8X annonce le bloc EXIF.
    const first = webpChunks(data)[0];
    const lossless = first?.type === 'VP8L';
    const alpha = lossless && (dataView(first.data).getUint32(1, true) >>> 28) & 1;
    vp8x = new Uint8Array(18);
    const view = dataView(vp8x);
    vp8x.set(encodeAscii('VP8X'));
    view.setUint32(4, 10, true);
    vp8x[8] = flagExif | (alpha ? flagAlpha : 0);
    setUint24(view, 12, size.width - 1);
    setUint24(view, 15, size.height - 1);
  }
  const header = new Uint8Array(8);
  header.set(encodeAscii('EXIF'));
  dataView(header).setUint32(4, exif.length, true);
  const padding = new Uint8Array(exif.length % 2);
  const riff = concat(encodeAscii('RIFF'), new Uint8Array(4), encodeAscii('WEBP'), vp8x, body, header, exif, padding);
  dataView(riff).setUint32(4, riff.length - 8, true);
  return riff;
}

function setUint24(view: DataView, offset: number, value: number) {
  view.setUint16(offset, value & 0xffff, true);
  view.setUint8(offset + 2, value >>> 16);
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crcTable[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function dataView(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function ascii(bytes: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...bytes.subarray(start, end));
}

function encodeAscii(text: string): Uint8Array {
  return Uint8Array.from(text, (c) => c.charCodeAt(0));
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const result = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}
