import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { BillingError, reserveCredits, startJob } from "@/lib/social/jobs";
import { runBrandKitJob, runColorJob, runTypoJob } from "@/lib/social/pipeline";

// Brand Kit: POST gera uma nova versão via IA (ou, com acao:"typo"/
// "color", só novas alternativas tipográficas/cromáticas de um kit
// existente); PATCH edita campos, aprova (vira referência) ou arquiva.

const postSchema = z.object({
  workspaceId: z.string().uuid(),
  instrucoes: z.string().max(800).optional(),
  acao: z.enum(["typo", "color"]).optional(),
  kitId: z.string().uuid().optional(),
});

const patchSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["rascunho", "aprovado", "arquivado"]).optional(),
  kit: z.record(z.string(), z.unknown()).optional(),
});

const delSchema = z.object({ id: z.string().uuid() });

export async function POST(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const parsed = postSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const limit = await authRateLimit("app-action", session.user.id, request.headers);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Aguarde antes de tentar novamente." }, { status: 429 });
  }
  const admin = createSupabaseAdminClient();
  const { data: ws } = await admin.from("social_workspaces").select("id")
    .eq("id", parsed.data.workspaceId).eq("user_id", session.user.id).maybeSingle();
  if (!ws) return NextResponse.json({ error: "Espaço não encontrado." }, { status: 404 });
  const acao = parsed.data.acao;
  if ((acao === "typo" || acao === "color") && !parsed.data.kitId) {
    return NextResponse.json({ error: "Guia não informado." }, { status: 400 });
  }

  const requestRef = crypto.randomUUID();
  const action = acao === "typo" ? "social_typo" : acao === "color" ? "social_color" : "social_brandkit";
  const businessRef = acao
    ? `${parsed.data.workspaceId}:${parsed.data.kitId}` : parsed.data.workspaceId;
  try {
    await reserveCredits(admin, {
      userId: session.user.id, action, businessRef, requestRef,
    });
  } catch (e) {
    if (e instanceof BillingError) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }
  const started = await startJob({
    userId: session.user.id, workspaceId: parsed.data.workspaceId,
    tipo: acao === "typo" ? "typo" : acao === "color" ? "color" : "brandkit",
    input: { instrucoes: parsed.data.instrucoes, kitId: parsed.data.kitId }, requestRef,
    run: acao === "typo" ? runTypoJob : acao === "color" ? runColorJob : runBrandKitJob,
  });
  if ("error" in started) {
    await admin.rpc("refund_credit_action", { p_user: session.user.id, p_request_ref: requestRef });
    return NextResponse.json({ error: started.error }, { status: started.status });
  }
  return NextResponse.json({ jobId: started.jobId }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || (!parsed.data.status && !parsed.data.kit)) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }
  const admin = createSupabaseAdminClient();
  const { data: kit } = await admin.from("brand_kits").select("id,workspace_id")
    .eq("id", parsed.data.id).eq("user_id", session.user.id).maybeSingle();
  if (!kit) return NextResponse.json({ error: "Guia não encontrado." }, { status: 404 });
  if (parsed.data.kit) {
    await admin.from("brand_kits").update({ kit: parsed.data.kit }).eq("id", kit.id);
  }
  if (parsed.data.status) {
    await admin.from("brand_kits").update({ status: parsed.data.status }).eq("id", kit.id);
    // Uma versão aprovada arquiva as outras — as criações usam sempre a
    // aprovada mais recente.
    if (parsed.data.status === "aprovado") {
      await admin.from("brand_kits").update({ status: "arquivado" })
        .eq("workspace_id", kit.workspace_id).eq("user_id", session.user.id)
        .neq("id", kit.id).eq("status", "aprovado");
    }
  }
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const parsed = delSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const admin = createSupabaseAdminClient();
  const { data: kit } = await admin.from("brand_kits").select("id")
    .eq("id", parsed.data.id).eq("user_id", session.user.id).maybeSingle();
  if (!kit) return NextResponse.json({ error: "Guia não encontrado." }, { status: 404 });
  await admin.from("brand_kits").delete().eq("id", kit.id);
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
