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

// Kanban do CRM: 4 métricas + colunas com tickets na mesma geometria real.
function TicketSkeleton({ ghost = false }: { ghost?: boolean }) {
  return (
    <div className="skel-ticket" style={ghost ? { opacity: .55 } : undefined}>
      <div className="skel-ticket-top">
        <div className="skel skel-photo" />
        <div className="skel-lines">
          <div className="skel skel-line w60" />
          <div className="skel skel-line w35" />
        </div>
      </div>
      <div className="skel skel-feat w90" />
      <div className="skel skel-feat w65" />
      <div className="skel-feat w80" />
    </div>
  );
}

const LANE_TICKETS = [2, 1, 0, 1, 0];

function KanbanSkeleton() {
  return (
    <>
      <div className="skel-kpis">
        {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skel-kpi skel" />)}
      </div>
      <div className="skel-kanban">
        {LANE_TICKETS.map((n, lane) => (
          <div className="skel-lane" key={lane}>
            <div className="skel-lane-head"><i /><b /><em /></div>
            {Array.from({ length: n }).map((_, i) => <TicketSkeleton key={i} />)}
            <div className="skel skel-feat" style={{ height: 34, opacity: .3 }} />
          </div>
        ))}
      </div>
    </>
  );
}

// Página de busca: painel do formulário + lista de resultados.
function SearchSkeleton() {
  return (
    <>
      <div className="skel-form">
        <div className="skel skel-line w60" />
        <div className="skel skel-feat w80" />
        <div className="skel skel-field" />
        <div className="skel skel-field" />
        <div className="skel skel-field" />
        <div className="skel skel-btn" />
      </div>
      {Array.from({ length: 4 }).map((_, i) => <Row key={i} />)}
    </>
  );
}

// Planos: cartões altos com preço, features e CTA na mesma proporção.
function PlanCard({ featured = false }: { featured?: boolean }) {
  return (
    <div className="skel-plan-card" style={featured ? { borderColor: "color-mix(in srgb,var(--violet) 45%,transparent)" } : undefined}>
      <div className="skel skel-line w35" />
      <div className="skel skel-price" />
      <div className="skel skel-feat w90" />
      <div className="skel skel-feat w80" />
      <div className="skel skel-feat w65" />
      <div className="skel skel-feat w80" />
      <div className="skel skel-feat w65" />
      <div className="skel skel-btn" style={{ marginTop: "auto" }} />
    </div>
  );
}

export function PageSkeleton({ variant = "list", rows = 5, cards = 6 }: {
  variant?: "list" | "cards" | "dash" | "plans" | "kanban" | "search";
  rows?: number;
  cards?: number;
}) {
  return (
    <div className="skel-page" aria-hidden="true">
      <div className="skel skel-head" />
      <div className="skel skel-sub" />
      {variant === "dash" && (
        <>
          <div className="skel-kpis">
            {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skel-kpi skel" />)}
          </div>
          {Array.from({ length: rows }).map((_, i) => <Row key={i} />)}
        </>
      )}
      {variant === "kanban" && <KanbanSkeleton />}
      {variant === "search" && <SearchSkeleton />}
      {variant === "plans" && (
        <div className="skel-grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))" }}>
          {[0, 1, 2].slice(0, Math.min(cards, 4)).map((i) => <PlanCard key={i} featured={i === 1} />)}
        </div>
      )}
      {variant === "cards" && (
        <div className="skel-grid">
          {Array.from({ length: cards }).map((_, i) => <Card key={i} />)}
        </div>
      )}
      {variant === "list" && Array.from({ length: rows }).map((_, i) => <Row key={i} />)}
    </div>
  );
}
