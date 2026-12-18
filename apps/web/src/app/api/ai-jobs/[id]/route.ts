import { NextResponse } from "next/server";
import { verifiedSession } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { attachSiteSubdomains } from "@/lib/domains/easypanel";

const STALE_MS = 8 * 60_000;

// Slugs já anexados neste processo — a checagem de job roda em loop e não
// pode bater na API do EasyPanel a cada poll.
const attachedSlugs = new Set<string>();

// Job concluído → garante a rota <slug>.seekerai.com.br no site-renderer.
// O gen-service às vezes roda sem EASYPANEL_*; o web sempre tem.
const checkedLeads = new Set<string>();

async function ensureSiteHost(leadId: string): Promise<void> {
  if (checkedLeads.has(leadId)) return;
  const admin = createSupabaseAdminClient();
  const { data: lead } = await admin.from("leads")
    .select("site_slug:dados->>siteSlug").eq("id", leadId).maybeSingle();
  const slug = (lead as { site_slug?: string | null } | null)?.site_slug;
  if (!slug || !/^[a-z0-9-]{2,80}$/.test(slug) || attachedSlugs.has(slug)) return;
  await attachSiteSubdomains(slug);
  attachedSlugs.add(slug);
  checkedLeads.add(leadId);
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const { id } = await params;
  const { data, error } = await session.supabase.from("ai_jobs")
    .select("id,status,lead_id,result,erro,progresso,etapa,eventos,created_at")
    .eq("id", id).maybeSingle();
  if (error || !data) return NextResponse.json({ error: "Geração não encontrada." }, { status: 404 });
  if (data.status === "done" && data.lead_id) {
    ensureSiteHost(data.lead_id).catch((err) =>
      console.error("[ai-jobs] attach subdomain falhou:", err));
  }
  if (data.status === "running" && Date.now() - new Date(data.created_at).getTime() > STALE_MS) {
    const erro = "A geração expirou. Tente novamente.";
    const admin = createSupabaseAdminClient();
    await admin.from("ai_jobs")
      .update({ status: "error", erro, updated_at: new Date().toISOString() })
      .eq("id", id).eq("status", "running");
    return NextResponse.json({ job: { ...data, status: "error", erro } },
      { headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({ job: data }, { headers: { "Cache-Control": "no-store" } });
}
