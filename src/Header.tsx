import './styles/header.css';

export function Header() {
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
      <p className="tagline">Convertir et compresser des images. Rien n’est envoyé : tout se passe dans ce navigateur.</p>
      <p className="badge">Aucune image envoyée</p>
    </header>
  );
}
