// Orbe de IA do SeekerAi — avatar animado dos copilotos (recepcionista, vendas).
// Duas camadas de conic-gradient girando em sentidos opostos + brilho superior.
export function AiOrb({ size = 26, className = "" }: { size?: number; className?: string }) {
  return (
    <span
      className={`ai-orb${className ? ` ${className}` : ""}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    ><i /></span>
  );
}
