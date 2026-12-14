import { describe, expect, it } from 'vitest';
import { outputName, uniqueNames } from './formats.ts';

describe('outputName', () => {
  it('remplace l’extension par celle du format de sortie', () => {
    expect(outputName('photo.jpeg', 'webp')).toBe('photo.webp');
    expect(outputName('logo.png', 'jpeg')).toBe('logo.jpg');
  });

  it('ne remplace que la dernière extension', () => {
    expect(outputName('vacances.2024.png', 'avif')).toBe('vacances.2024.avif');
  });

  it('ajoute l’extension à un nom qui n’en a pas', () => {
    expect(outputName('scan', 'png')).toBe('scan.png');
    expect(outputName('.image', 'png')).toBe('.image.png');
  });
});

describe('uniqueNames', () => {
  it('numérote les doublons à partir de 2, sans changer le premier', () => {
    expect(uniqueNames(['photo.webp', 'photo.webp', 'autre.webp', 'photo.webp'])).toEqual([
      'photo.webp',
      'photo-2.webp',
      'autre.webp',
      'photo-3.webp',
    ]);
  });

  it('ne réutilise pas un nom déjà pris par un fichier numéroté', () => {
    expect(uniqueNames(['photo-2.webp', 'photo.webp', 'photo.webp'])).toEqual([
      'photo-2.webp',
      'photo.webp',
      'photo-3.webp',
    ]);
  });

  it('ignore la casse, comme les systèmes de fichiers de macOS et de Windows', () => {
    expect(uniqueNames(['Photo.webp', 'photo.webp'])).toEqual(['Photo.webp', 'photo-2.webp']);
  });
});
