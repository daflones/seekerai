import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";

export const dynamic = "force-dynamic";

const signSchema = z.object({
  assinatura_nome: z.string().trim().min(3).max(120),
  assinatura_img: z.string().startsWith("data:image/png").max(200_000),
});

async function guard(request: NextRequest) {
  // Origin só é exigida em mutações — GET same-origin não envia o header.
  if (request.method !== "GET" && !allowedOrigin(request.headers.get("origin"))) {
    return { error: NextResponse.json({ error: "Origem não permitida." }, { status: 403 }) };
  }
  const session = await verifiedSession();
  if (!session) return { error: NextResponse.json({ error: "Entre novamente." }, { status: 401 }) };
  const limit = await authRateLimit("app-action", session.user.id, request.headers);
  if (!limit.allowed) return { error: NextResponse.json({ error: "Aguarde um instante." }, { status: 429 }) };
  return { session };
}

/** Detalhe completo (dono). */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await guard(request);
  if (ctx.error) return ctx.error;
  const { id } = await params;
  const { data } = await ctx.session!.supabase.from("contratos")
    .select("*").eq("id", id).eq("user_id", ctx.session!.user.id).maybeSingle();
  if (!data) return NextResponse.json({ error: "Contrato não encontrado." }, { status: 404 });
  return NextResponse.json({ contrato: data });
}

/** Assina (uma vez só) — grava nome + traço desenhado. */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await guard(request);
  if (ctx.error) return ctx.error;
  const { id } = await params;
  const parsed = signSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos." }, { status: 400 });
  }
  const { data: row, error } = await ctx.session!.supabase.from("contratos")
    .update({
      status: "assinado",
      assinatura_nome: parsed.data.assinatura_nome,
      assinatura_img: parsed.data.assinatura_img,
      assinatura_em: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id).eq("user_id", ctx.session!.user.id)
    .eq("status", "rascunho") // só assina rascunho — não regrava contrato assinado
    .select("id,status,assinatura_em").maybeSingle();
  if (error || !row) {
    return NextResponse.json({ error: "Não foi possível assinar (já assinado?)." }, { status: 400 });
  }
  return NextResponse.json({ ok: true, contrato: row });
}

/** Cancela/remove rascunho. */
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await guard(request);
  if (ctx.error) return ctx.error;
  const { id } = await params;
  await ctx.session!.supabase.from("contratos")
    .delete().eq("id", id).eq("user_id", ctx.session!.user.id).eq("status", "rascunho");
  return NextResponse.json({ ok: true });
}
