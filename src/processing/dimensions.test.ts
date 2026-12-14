import { describe, expect, it } from 'vitest';
import { fitWithin } from './dimensions.ts';

const photo = { width: 3000, height: 2000 };

describe('fitWithin', () => {
  it('garde la taille sans limite', () => {
    expect(fitWithin(photo, {})).toEqual(photo);
  });

  it('n’agrandit jamais une image plus petite que les limites', () => {
    expect(fitWithin(photo, { maxWidth: 4000, maxHeight: 4000 })).toEqual(photo);
  });

  it('réduit à la largeur maximale en gardant les proportions', () => {
    expect(fitWithin(photo, { maxWidth: 1000 })).toEqual({ width: 1000, height: 667 });
  });

  it('réduit à la hauteur maximale en gardant les proportions', () => {
    expect(fitWithin(photo, { maxHeight: 500 })).toEqual({ width: 750, height: 500 });
  });

  it('applique la limite la plus contraignante', () => {
    expect(fitWithin(photo, { maxWidth: 1500, maxHeight: 500 })).toEqual({ width: 750, height: 500 });
    expect(fitWithin(photo, { maxWidth: 600, maxHeight: 1000 })).toEqual({ width: 600, height: 400 });
  });

  it('ne descend jamais sous un pixel', () => {
    expect(fitWithin({ width: 1000, height: 1 }, { maxWidth: 10 })).toEqual({ width: 10, height: 1 });
  });
});
