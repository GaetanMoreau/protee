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

/** Résumé d'une ligne : « AVIF, qualité 62, 1920 px de large max, métadonnées retirées ». */
export function describeSettings({ format, quality, maxWidth, maxHeight, stripMetadata }: Settings): string {
  const { label, lossy, metadata } = outputFormats[format];
  const parts: string[] = [label];
  if (lossy) parts.push(`qualité ${String(quality)}`);
  if (maxWidth && maxHeight) parts.push(`${String(maxWidth)} × ${String(maxHeight)} px max`);
  else if (maxWidth) parts.push(`${String(maxWidth)} px de large max`);
  else if (maxHeight) parts.push(`${String(maxHeight)} px de haut max`);
  parts.push(stripMetadata || !metadata ? 'métadonnées retirées' : 'métadonnées gardées');
  return parts.join(', ');
}
