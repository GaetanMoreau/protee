// `metadata` : l'EXIF d'origine peut être recopié dans le fichier produit (l'encodeur AVIF ne l'écrit pas).
// `threads` : l'encodeur utilise plusieurs cœurs si la page est isolée (COOP et COEP).
export const outputFormats = {
  avif: { label: 'AVIF', mimeType: 'image/avif', extension: 'avif', lossy: true, alpha: true, metadata: false, threads: true },
  webp: { label: 'WebP', mimeType: 'image/webp', extension: 'webp', lossy: true, alpha: true, metadata: true, threads: false },
  jpeg: { label: 'JPEG', mimeType: 'image/jpeg', extension: 'jpg', lossy: true, alpha: false, metadata: true, threads: false },
  png: { label: 'PNG', mimeType: 'image/png', extension: 'png', lossy: false, alpha: true, metadata: true, threads: true },
} as const;

export type OutputFormat = keyof typeof outputFormats;

/** Formats lus, par type MIME. */
export const inputFormats: Readonly<Record<string, string>> = {
  'image/jpeg': 'JPEG',
  'image/png': 'PNG',
  'image/webp': 'WebP',
  'image/avif': 'AVIF',
  'image/gif': 'GIF',
  'image/heic': 'HEIC',
  'image/heif': 'HEIF',
};

// Le type d'un HEIC est souvent vide ou générique (Windows, Chrome) : l'extension le reconnaît.
const heifExtensions: Readonly<Record<string, string>> = { '.heic': 'HEIC', '.heif': 'HEIF' };

/**
 * Valeur de l'attribut accept : chaque type en toutes lettres, sans joker image/*. Safari convertit
 * tout fichier dont le type n'y figure pas exactement vers le premier type listé (bug WebKit 303803) :
 * avec le HEIC listé, une photo d'iPhone arrive telle quelle, sans passer par un JPEG intermédiaire.
 */
export const acceptAttribute = [...Object.keys(inputFormats), ...Object.keys(heifExtensions)].join(',');

/** Libellé du format d'un fichier reçu : par son type, sinon par son extension. */
export function inputLabel(file: { name: string; type: string }): string | undefined {
  return inputFormats[file.type] ?? heifExtensions[splitExtension(file.name)[1].toLowerCase()];
}

/** HEIC ou HEIF : seul Safari sait l'afficher tel quel. */
export function isHeifInput(file: { name: string; type: string }): boolean {
  const label = inputLabel(file);
  return label === 'HEIC' || label === 'HEIF';
}

/** Un type vide (extension inconnue du système) est tenté quand même : le décodeur tranchera. */
export function isAcceptedInput(file: { name: string; type: string }): boolean {
  return file.type === '' || inputLabel(file) !== undefined;
}

export function outputName(inputName: string, format: OutputFormat): string {
  const [base] = splitExtension(inputName);
  return `${base}.${outputFormats[format].extension}`;
}

/** Numérote les doublons (`photo.webp`, `photo-2.webp`) pour qu'aucun fichier n'en écrase un autre dans le zip. */
export function uniqueNames(names: readonly string[]): string[] {
  const taken = new Set<string>();
  return names.map((name) => {
    const [base, extension] = splitExtension(name);
    let candidate = name;
    for (let n = 2; taken.has(candidate.toLowerCase()); n++) candidate = `${base}-${String(n)}${extension}`;
    taken.add(candidate.toLowerCase());
    return candidate;
  });
}

function splitExtension(name: string): [base: string, extension: string] {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
}
