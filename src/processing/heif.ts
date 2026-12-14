import { ascii, concat, dataView } from './bytes.ts';

/**
 * Conteneur HEIF (ISO/IEC 23008-12), lu sans décoder l'image : reconnaître un HEIC, et trouver son
 * bloc EXIF, rangé comme un item « Exif » que décrivent les boîtes iinf et iloc de la boîte meta.
 */

// Marques des HEIF dont l'image est en HEVC. Un AVIF est aussi un HEIF, mais porte la marque avif.
const heicBrands = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'hevm', 'hevs', 'mif1', 'msf1']);
const avifBrands = new Set(['avif', 'avis']);

/** Octets à lire pour reconnaître un HEIC : la boîte ftyp, en tête de fichier. */
export const heicSniffBytes = 256;

export function isHeic(bytes: Uint8Array): boolean {
  if (ascii(bytes, 4, 8) !== 'ftyp') return false;
  const end = Math.min(dataView(bytes).getUint32(0), bytes.length);
  const brands = [ascii(bytes, 8, 12)];
  // Après la marque principale et sa version, les marques compatibles.
  for (let offset = 16; offset + 4 <= end; offset += 4) brands.push(ascii(bytes, offset, offset + 4));
  return !brands.some((brand) => avifBrands.has(brand)) && brands.some((brand) => heicBrands.has(brand));
}

/** Données TIFF de l'item Exif d'un HEIC ; absentes ou illisibles : undefined. */
export function heicExif(bytes: Uint8Array): Uint8Array | undefined {
  try {
    const meta = boxes(bytes, 0, bytes.length).find((box) => box.type === 'meta');
    if (!meta) return undefined;
    // meta, iinf, infe et iloc sont des « FullBox » : version (1 octet) et drapeaux (3) avant le contenu.
    const children = boxes(bytes, meta.start + 4, meta.end);
    const iinf = children.find((box) => box.type === 'iinf');
    const iloc = children.find((box) => box.type === 'iloc');
    const id = iinf && exifItemId(bytes, iinf);
    if (id === undefined || !iloc) return undefined;
    const item = itemData(bytes, iloc, id, children.find((box) => box.type === 'idat'));
    if (!item || item.length < 4) return undefined;
    // L'item commence par la position de l'en-tête TIFF, après un éventuel préfixe « Exif\0\0 ».
    const tiff = 4 + dataView(item).getUint32(0);
    return tiff < item.length ? item.subarray(tiff) : undefined;
  } catch {
    return undefined;
  }
}

interface Box {
  type: string;
  /** Début du contenu, après l'en-tête de la boîte. */
  start: number;
  end: number;
}

function boxes(bytes: Uint8Array, start: number, end: number): Box[] {
  const view = dataView(bytes);
  const found: Box[] = [];
  for (let offset = start; offset + 8 <= end; ) {
    let size = view.getUint32(offset);
    let header = 8;
    if (size === 1) {
      size = Number(view.getBigUint64(offset + 8));
      header = 16;
    } else if (size === 0) {
      size = end - offset;
    }
    if (size < header || offset + size > end) break;
    found.push({ type: ascii(bytes, offset + 4, offset + 8), start: offset + header, end: offset + size });
    offset += size;
  }
  return found;
}

function exifItemId(bytes: Uint8Array, iinf: Box): number | undefined {
  const view = dataView(bytes);
  const entries = iinf.start + (bytes[iinf.start] === 0 ? 6 : 8);
  for (const infe of boxes(bytes, entries, iinf.end)) {
    const version = bytes[infe.start] ?? 0;
    // Les versions 0 et 1 ne disent pas le type de l'item.
    if (infe.type !== 'infe' || version < 2) continue;
    const id = version === 2 ? view.getUint16(infe.start + 4) : view.getUint32(infe.start + 4);
    const type = infe.start + (version === 2 ? 8 : 10);
    if (ascii(bytes, type, type + 4) === 'Exif') return id;
  }
  return undefined;
}

/** Données d'un item : ses morceaux (extents), dans le fichier ou dans la boîte idat. */
function itemData(bytes: Uint8Array, iloc: Box, id: number, idat: Box | undefined): Uint8Array | undefined {
  let offset = iloc.start;
  const read = (size: number) => {
    let value = 0;
    for (let i = 0; i < size; i++) value = value * 256 + (bytes[offset + i] ?? 0);
    offset += size;
    return value;
  };
  const version = read(1);
  read(3);
  const [sizes, more] = [read(1), read(1)];
  const [offsetSize, lengthSize, baseOffsetSize] = [sizes >> 4, sizes & 15, more >> 4];
  const indexSize = version === 1 || version === 2 ? more & 15 : 0;
  const count = read(version < 2 ? 2 : 4);
  for (let i = 0; i < count; i++) {
    const itemId = read(version < 2 ? 2 : 4);
    const method = version === 1 || version === 2 ? read(2) & 15 : 0;
    read(2); // data_reference_index : 0, ce fichier
    const base = read(baseOffsetSize);
    const extents = Array.from({ length: read(2) }, () => {
      read(indexSize);
      return { start: base + read(offsetSize), length: read(lengthSize) };
    });
    if (itemId !== id) continue;
    // Méthode 0 : positions dans le fichier ; 1 : dans la boîte idat. La 2 (autre item) n'est pas lue.
    const source = method === 0 ? bytes : method === 1 && idat ? bytes.subarray(idat.start, idat.end) : undefined;
    if (!source) return undefined;
    const parts = extents.map(({ start, length }) => source.subarray(start, length === 0 ? source.length : start + length));
    return parts.length === 1 ? parts[0] : concat(...parts);
  }
  return undefined;
}
