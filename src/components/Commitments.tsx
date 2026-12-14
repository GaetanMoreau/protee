/** Premier lancement : ce que Proteus promet, avant même la première image. */
export function Commitments() {
  return (
    <ul className="commitments" aria-label="Engagements">
      <li>
        <strong>Rien n’est envoyé.</strong> Le traitement se fait sur cet ordinateur.
      </li>
      <li>
        <strong>Hors ligne</strong> une fois la page chargée.
      </li>
      <li>
        <strong>Position GPS retirée</strong> par défaut, au choix.
      </li>
    </ul>
  );
}
