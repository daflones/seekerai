import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { BillingError, reserveCredits, startJob } from "@/lib/social/jobs";
import { runAnalyzeJob } from "@/lib/social/pipeline";

// Análise do lead (Brand Analyst): job detached em social_jobs.

const bodySchema = z.object({ workspaceId: z.string().uuid() });

export async function POST(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const limit = await authRateLimit("app-action", session.user.id, request.headers);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Aguarde antes de tentar novamente." }, { status: 429 });
  }
  const admin = createSupabaseAdminClient();
  const { data: ws } = await admin.from("social_workspaces").select("id")
    .eq("id", parsed.data.workspaceId).eq("user_id", session.user.id).maybeSingle();
  if (!ws) return NextResponse.json({ error: "Espaço não encontrado." }, { status: 404 });

  const requestRef = crypto.randomUUID();
  try {
    await reserveCredits(admin, {
      userId: session.user.id, action: "social_analyze",
      businessRef: parsed.data.workspaceId, requestRef,
    });
  } catch (e) {
    if (e instanceof BillingError) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }
  const started = await startJob({
    userId: session.user.id, workspaceId: parsed.data.workspaceId,
    tipo: "analyze", input: {}, requestRef, run: runAnalyzeJob,
  });
  if ("error" in started) {
    await admin.rpc("refund_credit_action", { p_user: session.user.id, p_request_ref: requestRef });
    return NextResponse.json({ error: started.error }, { status: started.status });
  }
  return NextResponse.json({ jobId: started.jobId }, { headers: { "Cache-Control": "no-store" } });
}
