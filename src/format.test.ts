import { describe, expect, it } from 'vitest';
import { describeSettings, formatChange, formatDimensions, formatSize } from './format.ts';

// Espaces d'Intl en français : fine insécable devant l'unité et entre les milliers, insécable devant %.
const thin = ' ';
const nbsp = ' ';

describe('formatSize', () => {
  it('passe aux Mo à partir d’un million d’octets, avec une décimale', () => {
    expect(formatSize(6_200_000)).toBe(`6,2${thin}Mo`);
    expect(formatSize(1_000_000)).toBe(`1${thin}Mo`);
  });

  it('donne les ko sans décimale, sauf sous 10 ko', () => {
    expect(formatSize(812_345)).toBe(`812${thin}ko`);
    expect(formatSize(1_234)).toBe(`1,2${thin}ko`);
  });

  it('donne les octets sous 1 ko', () => {
    expect(formatSize(14)).toBe(`14${thin}o`);
  });
});

describe('formatChange', () => {
  it('arrondit au pour cent, avec un vrai signe moins pour un gain', () => {
    expect(formatChange(6_200_000, 812_000)).toBe(`−87${nbsp}%`);
  });

  it('ne descend pas à −100 % tant que le fichier produit n’est pas vide', () => {
    expect(formatChange(20_000_000, 5_200)).toBe(`−99${nbsp}%`);
  });

  it('signale une hausse et l’absence de changement', () => {
    expect(formatChange(100, 112)).toBe(`+12${nbsp}%`);
    expect(formatChange(100, 100)).toBe(`0${nbsp}%`);
  });
});

describe('formatDimensions', () => {
  it('sépare les milliers', () => {
    expect(formatDimensions({ width: 24_000, height: 6_000 })).toBe(`24${thin}000 × 6${thin}000`);
  });
});

describe('describeSettings', () => {
  const avif = { format: 'avif', quality: 62, maxWidth: 1920, maxHeight: undefined, stripMetadata: false } as const;

  it('ne cite que ce qui compte pour le format', () => {
    expect(describeSettings(avif)).toBe('AVIF, qualité 62, 1920 px de large max, métadonnées retirées');
    expect(describeSettings({ ...avif, format: 'png', maxWidth: undefined })).toBe('PNG, métadonnées gardées');
  });

  it('donne les deux limites quand il y en a deux', () => {
    expect(describeSettings({ ...avif, format: 'webp', maxHeight: 1080, stripMetadata: true })).toBe(
      'WebP, qualité 62, 1920 × 1080 px max, métadonnées retirées',
    );
  });

  it('tient en une courte ligne sur téléphone', () => {
    expect(describeSettings(avif, 'short')).toBe('AVIF · 62 · 1920 px · sans GPS');
    expect(describeSettings({ ...avif, format: 'jpeg', maxWidth: undefined, maxHeight: 1080 }, 'short')).toBe(
      'JPEG · 62 · 1080 px de haut · avec GPS',
    );
    expect(describeSettings({ ...avif, format: 'png', maxWidth: undefined }, 'short')).toBe('PNG · avec GPS');
  });
});
