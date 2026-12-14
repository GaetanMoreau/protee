// Icônes décoratives : le texte ou l'aria-label voisin porte déjà le sens.
const common = { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'aria-hidden': true } as const;

export function DownloadIcon() {
  return (
    <svg {...common} strokeWidth={2} strokeLinecap="square">
      <path d="M12 4v12M7 11l5 5 5-5M5 20h14" />
    </svg>
  );
}

export function WarningIcon() {
  return (
    <svg {...common} strokeWidth={2.2}>
      <path d="M12 3 2 21h20Z" />
      <path d="M12 10v5M12 18v.5" />
    </svg>
  );
}

export function PinIcon() {
  return (
    <svg {...common} width={18} height={18} strokeWidth={2}>
      <path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12Z" />
      <circle cx="12" cy="9" r="2.5" />
    </svg>
  );
}
