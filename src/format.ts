import type { Size } from './processing/dimensions.ts';
import { outputFormats } from './processing/formats.ts';
import type { Settings } from './queue/queue.ts';

const megabytes = new Intl.NumberFormat('fr-FR', { style: 'unit', unit: 'megabyte', maximumFractionDigits: 1 });
const kilobytes = new Intl.NumberFormat('fr-FR', { style: 'unit', unit: 'kilobyte', maximumFractionDigits: 0 });
const smallKilobytes = new Intl.NumberFormat('fr-FR', { style: 'unit', unit: 'kilobyte', maximumFractionDigits: 1 });
const bytes = new Intl.NumberFormat('fr-FR', { style: 'unit', unit: 'byte' });
const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', signDisplay: 'exceptZero' });
const integer = new Intl.NumberFormat('fr-FR');

/** Poids en Mo ou en ko (unités décimales, comme les systèmes de fichiers de macOS). */
export function formatSize(size: number): string {
  if (size >= 1e6) return megabytes.format(size / 1e6);
  if (size < 1e3) return bytes.format(size);
  return (size < 1e4 ? smallKilobytes : kilobytes).format(size / 1e3);
}

/** Variation du poids, avec un vrai signe moins : « −87 % ». */
export function formatChange(before: number, after: number): string {
  // Un fichier qui pèse encore quelque chose n'a pas fondu de 100 % : l'arrondi ne doit pas le dire.
  const change = Math.max(after / before - 1, after > 0 ? -0.99 : -1);
  return percent.format(change).replace('-', '−');
}

export function formatDimensions({ width, height }: Size): string {
  return `${integer.format(width)} × ${integer.format(height)}`;
}

export function plural(count: number, singular: string, pluralForm: string): string {
  return `${String(count)} ${count === 1 ? singular : pluralForm}`;
}

const wordings = {
  long: {
    separator: ', ',
    quality: (quality: string) => `qualité ${quality}`,
    box: (width: string, height: string) => `${width} × ${height} px max`,
    width: (width: string) => `${width} px de large max`,
    height: (height: string) => `${height} px de haut max`,
    stripped: 'métadonnées retirées',
    kept: 'métadonnées gardées',
  },
  // Repliée sur téléphone : la largeur maximale, de loin la plus courante, se passe de précision.
  short: {
    separator: ' · ',
    quality: (quality: string) => quality,
    box: (width: string, height: string) => `${width} × ${height} px`,
    width: (width: string) => `${width} px`,
    height: (height: string) => `${height} px de haut`,
    stripped: 'sans GPS',
    kept: 'avec GPS',
  },
};

/**
 * Réglages en une ligne : « AVIF, qualité 62, 1920 px de large max, métadonnées retirées », ou en
 * bref « AVIF · 62 · 1920 px · sans GPS ».
 */
export function describeSettings(
  { format, quality, maxWidth, maxHeight, stripMetadata }: Settings,
  length: keyof typeof wordings = 'long',
): string {
  const { label, lossy, metadata } = outputFormats[format];
  const words = wordings[length];
  const parts: string[] = [label];
  if (lossy) parts.push(words.quality(String(quality)));
  if (maxWidth && maxHeight) parts.push(words.box(String(maxWidth), String(maxHeight)));
  else if (maxWidth) parts.push(words.width(String(maxWidth)));
  else if (maxHeight) parts.push(words.height(String(maxHeight)));
  parts.push(stripMetadata || !metadata ? words.stripped : words.kept);
  return parts.join(words.separator);
}
