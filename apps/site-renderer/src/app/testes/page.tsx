import Link from "next/link";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sites de teste por nicho — SeekerAI", robots: { index: false } };

/** Índice dos sites teste-* com links pras variantes de composição (?seed). */
export default async function TestesIndex() {
  const admin = createSupabaseAdminClient();
  const { data: sites } = await admin
    .from("sites")
    .select("slug,nome,config")
    .like("slug", "teste-%")
    .order("slug", { ascending: true });
  const rows = (sites ?? []).map((s) => {
    const cfg = (s.config ?? {}) as { tema?: { paleta?: string }; fotos?: { hero?: string } };
    return { slug: s.slug as string, nome: s.nome as string, paleta: cfg.tema?.paleta ?? "?", hero: cfg.fotos?.hero ?? null };
  });
  return (
    <main style={{ minHeight: "100dvh", background: "#0c0c10", color: "#ece8df", fontFamily: "system-ui, sans-serif", padding: "48px 5vw" }}>
      <p style={{ letterSpacing: 4, fontSize: 12, color: "#c9a05c", margin: "0 0 8px" }}>SEEKERAI · QA DE NICHOS</p>
      <h1 style={{ fontSize: 34, margin: "0 0 6px" }}>Sites de teste por nicho</h1>
      <p style={{ color: "#9a97a8", margin: "0 0 32px", fontSize: 14 }}>
        Cada card abre a composição salva; os chips V1–V4 recompõem a página
        com seeds diferentes (variantes reais do compositor, sem gravar nada).
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(300px,1fr))", gap: 16 }}>
        {rows.map((r) => (
          <div key={r.slug} style={{ background: "#14141b", border: "1px solid #23232e", borderRadius: 14, overflow: "hidden" }}>
            {r.hero ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={r.hero} alt="" style={{ width: "100%", height: 130, objectFit: "cover", display: "block", opacity: 0.9 }} />
            ) : (
              <div style={{ height: 130, display: "grid", placeItems: "center", color: "#3a3a48", fontSize: 32 }}>◈</div>
            )}
            <div style={{ padding: "14px 16px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                <strong style={{ fontSize: 15 }}>{r.nome}</strong>
                <span style={{ fontSize: 11, color: "#c9a05c", letterSpacing: 1 }}>{r.paleta}</span>
              </div>
              <div style={{ fontSize: 12, color: "#7c7a8c", margin: "4px 0 12px" }}>{r.slug}</div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <Link href={`/site/${r.slug}`} style={chipStyle(true)}>abrir</Link>
                {[1, 2, 3, 4].map((n) => (
                  <Link key={n} href={`/site/${r.slug}?seed=${n}`} style={chipStyle(false)}>V{n}</Link>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}

const chipStyle = (primary: boolean): React.CSSProperties => ({
  fontSize: 12,
  padding: "6px 12px",
  borderRadius: 999,
  textDecoration: "none",
  border: "1px solid " + (primary ? "#c9a05c" : "#2e2e3c"),
  background: primary ? "#c9a05c" : "transparent",
  color: primary ? "#14141b" : "#b9b6c8",
});
