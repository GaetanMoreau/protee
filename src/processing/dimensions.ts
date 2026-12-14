export interface Size {
  width: number;
  height: number;
}

export interface MaxSize {
  maxWidth?: number | undefined;
  maxHeight?: number | undefined;
}

/** Plus grande taille qui tient dans les limites en gardant les proportions, sans jamais agrandir. */
export function fitWithin(size: Size, { maxWidth = Infinity, maxHeight = Infinity }: MaxSize): Size {
  const scale = Math.min(1, maxWidth / size.width, maxHeight / size.height);
  return {
    width: Math.max(1, Math.round(size.width * scale)),
    height: Math.max(1, Math.round(size.height * scale)),
  };
}
