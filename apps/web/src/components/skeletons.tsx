// Skeletons de rota (loading.tsx): placeholders com shimmer que
// imitam a estrutura real de cada seção — sem telas vazias nem
// layout shift quando o conteúdo chega.

function Row() {
  return (
    <div className="skel-row">
      <div className="skel skel-avatar" />
      <div className="skel-lines">
        <div className="skel skel-line w60" />
        <div className="skel skel-line w35" />
      </div>
      <div className="skel skel-chip" />
    </div>
  );
}

function Card() {
  return (
    <div className="skel-card">
      <div className="skel skel-card-img" />
      <div className="skel skel-line w60" />
      <div className="skel skel-line w35" />
    </div>
  );
}

export function PageSkeleton({ variant = "list", rows = 5, cards = 6 }: {
  variant?: "list" | "cards" | "dash" | "plans";
  rows?: number;
  cards?: number;
}) {
  return (
    <div className="skel-page" aria-hidden="true">
      <div className="skel skel-head" />
      <div className="skel skel-sub" />
      {variant === "dash" && (
        <div className="skel-kpis">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skel-kpi skel" />)}
        </div>
      )}
      {variant === "cards" || variant === "plans" ? (
        <div className="skel-grid" style={variant === "plans" ? { gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))" } : undefined}>
          {Array.from({ length: variant === "plans" ? Math.min(cards, 4) : cards }).map((_, i) => <Card key={i} />)}
        </div>
      ) : (
        Array.from({ length: rows }).map((_, i) => <Row key={i} />)
      )}
    </div>
  );
}
