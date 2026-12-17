// Ícones próprios da marca pros planos e ofertas — desenhados à mão no
// vocabulário do Seeker (lupa, radar, coroa, selo de %), sem cara de
// biblioteca genérica.
type IconProps = { size?: number; className?: string };

function svg(size: number) {
  return {
    width: size, height: size, viewBox: "0 0 24 24", fill: "none",
    stroke: "currentColor", strokeWidth: 1.9,
    strokeLinecap: "round" as const, strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
}

// Lupa da marca Seeker — plano em destaque (Pro).
export function SeekerMarkIcon({ size = 21, className }: IconProps) {
  return (
    <svg {...svg(size)} className={className}>
      <circle cx="10.4" cy="10.4" r="6.4" />
      <path d="M15.3 15.3 20.2 20.2" />
      <circle cx="10.4" cy="10.4" r="1.7" fill="currentColor" stroke="none" />
    </svg>
  );
}

// Radar de prospecção — plano de entrada (Essencial).
export function RadarIcon({ size = 21, className }: IconProps) {
  return (
    <svg {...svg(size)} className={className}>
      <circle cx="12" cy="12" r="8.2" />
      <circle cx="12" cy="12" r="4.4" opacity=".5" />
      <path d="M12 12 16.8 7.2" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  );
}

// Coroa geométrica com gema — tier máximo (King).
export function CrownBrandIcon({ size = 21, className }: IconProps) {
  return (
    <svg {...svg(size)} className={className}>
      <path d="M4.2 17 3 8.6l5.2 3.9L12 5.8l3.8 6.7L21 8.6 19.8 17z" />
      <path d="M5.4 20.2h13.2" />
      <circle cx="12" cy="13.4" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

// Selo de desconto: losango com % — faixas de oferta.
export function PercentBadgeIcon({ size = 21, className }: IconProps) {
  return (
    <svg {...svg(size)} className={className}>
      <rect x="4.8" y="4.8" width="14.4" height="14.4" rx="3.4" transform="rotate(45 12 12)" />
      <path d="M9.6 14.4 14.4 9.6" />
      <circle cx="9.9" cy="9.9" r=".95" fill="currentColor" stroke="none" />
      <circle cx="14.1" cy="14.1" r=".95" fill="currentColor" stroke="none" />
    </svg>
  );
}
