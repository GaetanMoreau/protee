import type { OutputFormat } from './formats.ts';

type Encoder = (image: ImageData, quality: number) => Promise<ArrayBuffer>;

// Chaque encodeur est importé à la demande : un format jamais choisi n'est jamais téléchargé.
const encoders: Record<OutputFormat, Encoder> = {
  jpeg: async (image, quality) => {
    const { default: encode } = await import('@jsquash/jpeg/encode');
    return encode(image, { quality });
  },
  webp: async (image, quality) => {
    const { default: encode } = await import('@jsquash/webp/encode');
    return encode(image, { quality });
  },
  avif: async (image, quality) => {
    const { default: encode } = await import('@jsquash/avif/encode');
    return encode(image, { quality });
  },
  // PNG est sans perte : la qualité ne s'applique pas.
  png: async (image) => {
    const { default: optimise } = await import('@jsquash/oxipng/optimise');
    return optimise(image);
  },
};

export function encode(image: ImageData, format: OutputFormat, quality: number): Promise<ArrayBuffer> {
  return encoders[format](image, quality);
}
