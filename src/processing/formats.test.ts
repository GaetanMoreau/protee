import { describe, expect, it } from 'vitest';
import { acceptAttribute, inputLabel, isAcceptedInput, isHeifInput, outputName, uniqueNames } from './formats.ts';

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

describe('formats d’entrée', () => {
  it('reconnaît un HEIC à son type, ou à son extension quand le type est vide ou générique', () => {
    expect(inputLabel({ name: 'IMG_0001.HEIC', type: 'image/heic' })).toBe('HEIC');
    expect(inputLabel({ name: 'IMG_0001.HEIC', type: '' })).toBe('HEIC');
    expect(isAcceptedInput({ name: 'scan.heif', type: 'application/octet-stream' })).toBe(true);
    expect(isAcceptedInput({ name: 'scan.tiff', type: 'image/tiff' })).toBe(false);
    expect(isHeifInput({ name: 'IMG_0001.heic', type: '' })).toBe(true);
    expect(isHeifInput({ name: 'photo.jpg', type: 'image/jpeg' })).toBe(false);
  });

  it('liste chaque type en toutes lettres, sans joker que Safari prendrait au pied de la lettre', () => {
    expect(acceptAttribute.split(',')).toEqual(expect.arrayContaining(['image/jpeg', 'image/heic', 'image/heif', '.heic']));
    expect(acceptAttribute).not.toContain('*');
    expect(acceptAttribute.startsWith('image/jpeg,')).toBe(true);
  });
});
