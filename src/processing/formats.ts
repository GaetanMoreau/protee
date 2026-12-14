export const outputFormats = {
  jpeg: { label: 'JPEG', mimeType: 'image/jpeg', extension: 'jpg', lossy: true, alpha: false },
  webp: { label: 'WebP', mimeType: 'image/webp', extension: 'webp', lossy: true, alpha: true },
  avif: { label: 'AVIF', mimeType: 'image/avif', extension: 'avif', lossy: true, alpha: true },
  png: { label: 'PNG', mimeType: 'image/png', extension: 'png', lossy: false, alpha: true },
} as const;

export type OutputFormat = keyof typeof outputFormats;

export const acceptedInputTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'];

export function outputName(inputName: string, format: OutputFormat): string {
  const dot = inputName.lastIndexOf('.');
  const base = dot > 0 ? inputName.slice(0, dot) : inputName;
  return `${base}.${outputFormats[format].extension}`;
}
