import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { BillingError, reserveCredits } from "@/lib/social/jobs";
import { genStudioText } from "@/lib/social/pipeline";

// Assistentes rápidos da aba Criar arte: sugere tema (preenche o
// briefing) ou legenda+hashtags. Cada geração custa 1 crédito
// (ação social_text) — sem job, resposta síncrona.

const assistSchema = z.object({
  workspaceId: z.string().uuid(),
  kind: z.enum(["tema", "legenda"]),
  hint: z.string().max(1500).optional(),
  previous: z.string().max(4000).optional(),
});

export async function POST(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const parsed = assistSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const { workspaceId } = parsed.data;
  const limit = await authRateLimit("app-action", session.user.id, request.headers);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Aguarde antes de tentar novamente." }, { status: 429 });
  }
  const admin = createSupabaseAdminClient();
  const { data: ws } = await admin.from("social_workspaces").select("id")
    .eq("id", workspaceId).eq("user_id", session.user.id).maybeSingle();
  if (!ws) return NextResponse.json({ error: "Espaço não encontrado." }, { status: 404 });

  const requestRef = crypto.randomUUID();
  try {
    await reserveCredits(admin, {
      userId: session.user.id, action: "social_text",
      businessRef: workspaceId, requestRef,
    });
  } catch (e) {
    if (e instanceof BillingError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    throw e;
  }

  const r = await genStudioText({
    workspaceId, userId: session.user.id, kind: parsed.data.kind,
    hint: parsed.data.hint, previous: parsed.data.previous,
  });
  if (!r.ok) {
    await admin.rpc("refund_credit_action", { p_user: session.user.id, p_request_ref: requestRef });
    return NextResponse.json({ error: r.error ?? "Falha na geração." }, { status: 422 });
  }
  return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
}
