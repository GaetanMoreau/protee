import { decode } from './decode.ts';
import { fitWithin, type MaxSize, type Size } from './dimensions.ts';
import { encode } from './encode.ts';
import { embedExif } from './exif.ts';
import { outputFormats, type OutputFormat } from './formats.ts';

export interface ProcessOptions extends MaxSize {
  format: OutputFormat;
  /** De 0 à 100, ignorée pour les formats sans perte. */
  quality: number;
  /** Bloc EXIF à recopier dans le fichier produit ; sans lui, aucune métadonnée n'est écrite. */
  exif?: Uint8Array | undefined;
  /** Voir DecodeOptions. */
  maxPixels?: number | undefined;
}

export interface ProcessResult {
  data: ArrayBuffer;
  source: Size;
  width: number;
  height: number;
}

export type Progress = { stage: 'decode' } | { stage: 'resize' | 'encode'; source: Size; output: Size };

export async function processImage(
  file: Blob,
  options: ProcessOptions,
  onProgress: (progress: Progress) => void = () => undefined,
): Promise<ProcessResult> {
  const { format } = options;
  onProgress({ stage: 'decode' });
  const { image: decoded, source } = await decode(file, {
    background: outputFormats[format].alpha ? undefined : 'white',
    maxPixels: options.maxPixels,
  });
  const size = fitWithin(decoded, options);
  const resized = size.width !== decoded.width || size.height !== decoded.height;
  if (resized) onProgress({ stage: 'resize', source, output: size });
  const image = resized ? await resize(decoded, size) : decoded;
  onProgress({ stage: 'encode', source, output: size });
  let data = await encode(image, format, options.quality);
  if (options.exif && outputFormats[format].metadata) {
    data = embedExif(new Uint8Array(data), format, options.exif, size).buffer as ArrayBuffer;
  }
  return { data, source, width: image.width, height: image.height };
}

async function resize(image: ImageData, size: Size): Promise<ImageData> {
  const { default: resizeImage } = await import('@jsquash/resize');
  return resizeImage(image, size);
}
