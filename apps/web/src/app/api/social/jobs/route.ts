import { NextResponse, type NextRequest } from "next/server";
import { verifiedSession } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

// Status dos jobs do Social Studio (poll do frontend) + limpeza de jobs
// presos em 'running' (processo morreu no meio) com estorno.

const STALE_MS = 10 * 60_000;

export async function GET(request: NextRequest) {
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const admin = createSupabaseAdminClient();
  const id = request.nextUrl.searchParams.get("id");
  if (id) {
    const { data } = await admin.from("social_jobs").select("*")
      .eq("id", id).eq("user_id", session.user.id).maybeSingle();
    if (!data) return NextResponse.json({ error: "Job não encontrado." }, { status: 404 });
    if (data.status === "running" && Date.now() - Date.parse(String(data.created_at)) > STALE_MS) {
      await admin.from("social_jobs").update({
        status: "error", erro: "A geração expirou. Tente novamente.",
      }).eq("id", data.id).eq("status", "running");
      const ref = (data.input as Record<string, unknown>)?.requestRef;
      const n = Number((data.input as Record<string, unknown>)?.refCount ?? 0);
      if (typeof ref === "string" && ref) {
        const refs = n > 0 ? Array.from({ length: n }, (_, i) => `${ref}:${i}`) : [ref];
        for (const r of refs) {
          await admin.rpc("refund_credit_action", { p_user: session.user.id, p_request_ref: r });
        }
      }
      return NextResponse.json({ job: { ...data, status: "error", erro: "A geração expirou. Tente novamente." } },
        { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ job: data }, { headers: { "Cache-Control": "no-store" } });
  }
  const ws = request.nextUrl.searchParams.get("workspaceId");
  const { data } = await admin.from("social_jobs")
    .select("id,tipo,status,progresso,etapa,eventos,erro,result,created_at")
    .eq("user_id", session.user.id)
    .eq(ws ? "workspace_id" : "user_id", ws ?? session.user.id)
    .order("created_at", { ascending: false }).limit(10);
  return NextResponse.json({ jobs: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}
