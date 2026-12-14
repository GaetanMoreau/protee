import { acceptAttribute } from '../processing/formats.ts';
import '../styles/dropzone.css';

interface Props {
  onFiles: (files: FileList) => void;
}

/** Champ de choix des fichiers : le focus y revient quand la liste se vide. */
export const fileInputId = 'file-input';

/** Choix des fichiers au clavier ou à la souris ; le dépôt, lui, est accepté sur toute la page. */
export function Dropzone({ onFiles }: Props) {
  return (
    <label className="dropzone">
      <span className="dropzone-title">Déposez vos images</span>
      <span className="dropzone-hint">
        ou <span className="dropzone-link">choisissez des fichiers</span> · JPEG, PNG, WebP, AVIF, GIF, HEIC
      </span>
      {/* Sur téléphone, pas de glisser-déposer : un bouton, à la place des deux lignes précédentes. */}
      <span className="dropzone-button">+ Ajouter des images</span>
      <input
        className="visually-hidden"
        id={fileInputId}
        type="file"
        multiple
        accept={acceptAttribute}
        onChange={(event) => {
          const { files } = event.currentTarget;
          if (files?.length) onFiles(files);
          // Rechoisir le même fichier doit l'ajouter à nouveau.
          event.currentTarget.value = '';
        }}
      />
    </label>
  );
}
