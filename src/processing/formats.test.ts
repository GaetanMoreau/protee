import { describe, expect, it } from 'vitest';
import { outputName } from './formats.ts';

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
