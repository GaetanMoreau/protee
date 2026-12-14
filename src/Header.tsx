import { OfflineIcon } from './components/icons.tsx';
import { useOnline } from './offline.ts';
import { listHash } from './route.ts';
import './styles/header.css';

interface Props {
  /** Nom de l'image comparée : l'accroche laisse place au chemin de retour vers la liste. */
  current?: string | undefined;
}

export function Header({ current }: Props) {
  const online = useOnline();
  return (
    <header className="header">
      <h1 className="brand">
        {/* Un carré dont un coin s'arrondit ; au centre, la même forme réduite. */}
        <svg className="brand-mark" viewBox="0 0 24 24" aria-hidden="true">
          <path className="brand-mark-shape" d="M2 2H22V12A10 10 0 0 1 12 22H2Z" />
          <path className="brand-mark-core" d="M8 8H14V11A3 3 0 0 1 11 14H8Z" />
        </svg>
        Proteus
      </h1>
      {current ? (
        <nav className="breadcrumb" aria-label="Fil d’Ariane">
          <a href={listHash}>← Toutes les images</a>
          <span aria-hidden="true">/</span>
          <span className="breadcrumb-current" aria-current="page">
            {current}
          </span>
        </nav>
      ) : (
        <p className="tagline">Convertir et compresser des images. Rien n’est envoyé : tout se passe dans ce navigateur.</p>
      )}
      {/* Annoncé quand la connexion tombe ou revient. */}
      <p className={online ? 'badge' : 'badge badge--offline'} role="status">
        {!online && <OfflineIcon />}
        {online ? 'Aucune image envoyée' : 'Hors ligne · tout fonctionne'}
      </p>
    </header>
  );
}
