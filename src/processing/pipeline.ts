import { decode } from './decode.ts';
import { fitWithin, type MaxSize } from './dimensions.ts';
import { encode } from './encode.ts';
import { outputFormats, type OutputFormat } from './formats.ts';

export interface ProcessOptions extends MaxSize {
  format: OutputFormat;
  /** De 0 à 100, ignorée pour les formats sans perte. */
  quality: number;
}

export interface ProcessResult {
  data: ArrayBuffer;
  width: number;
  height: number;
}

export async function processImage(file: Blob, options: ProcessOptions): Promise<ProcessResult> {
  const decoded = await decode(file, outputFormats[options.format].alpha ? undefined : 'white');
  const size = fitWithin(decoded, options);
  const image =
    size.width === decoded.width && size.height === decoded.height ? decoded : await resize(decoded, size);
  const data = await encode(image, options.format, options.quality);
  return { data, width: image.width, height: image.height };
}

async function resize(image: ImageData, size: { width: number; height: number }): Promise<ImageData> {
  const { default: resizeImage } = await import('@jsquash/resize');
  return resizeImage(image, size);
}
