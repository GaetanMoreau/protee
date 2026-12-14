import { zipSync, type Zippable } from 'fflate';

/**
 * Archive sans compression : les images le sont déjà. La version synchrone de fflate, parce que
 * l'asynchrone crée ses workers depuis des adresses blob:, que la CSP refuse.
 */
export async function zipFiles(files: readonly { name: string; blob: Blob }[]): Promise<Blob> {
  const entries: Zippable = {};
  for (const { name, blob } of files) entries[name] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }];
  return new Blob([zipSync(entries)], { type: 'application/zip' });
}

export function saveFile(blob: Blob, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  // Safari lit l'adresse après le clic : la libérer au tour suivant ferait échouer le téléchargement.
  setTimeout(() => { URL.revokeObjectURL(link.href); }, 60_000);
}
