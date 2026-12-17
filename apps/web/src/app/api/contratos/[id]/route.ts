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

// O dono pode assinar a parte dele OU marcar a contratante como
// assinada (quando ela confirmou por fora — WhatsApp, presencial…).
const patchSchema = z.union([signSchema, z.object({ acao: z.literal("contratante_ok") })]);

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

/** Assina a parte do dono OU marca a contratante como assinada. */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await guard(request);
  if (ctx.error) return ctx.error;
  const { id } = await params;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos." }, { status: 400 });
  }
  const db = ctx.session!.supabase;
  const uid = ctx.session!.user.id;
  const now = new Date().toISOString();

  if ("acao" in parsed.data) {
    const { data: atual } = await db.from("contratos")
      .select("status,assinatura_em,contratante,contratante_assinatura_em").eq("id", id).eq("user_id", uid).maybeSingle();
    if (!atual || atual.status === "cancelado" || atual.contratante_assinatura_em) {
      return NextResponse.json({ error: "Não foi possível confirmar." }, { status: 400 });
    }
    const { data: row, error } = await db.from("contratos")
      .update({
        status: atual.assinatura_em ? "vigente" : "assinado",
        contratante_assinatura_nome: (atual.contratante as { nome?: string } | null)?.nome ?? null,
        contratante_assinatura_em: now,
        updated_at: now,
      })
      .eq("id", id).eq("user_id", uid)
      .select("id,status,contratante_assinatura_em").maybeSingle();
    if (error || !row) return NextResponse.json({ error: "Não foi possível confirmar." }, { status: 400 });
    return NextResponse.json({ ok: true, contrato: row });
  }

  const { data: atual } = await db.from("contratos")
    .select("status,contratante_assinatura_em").eq("id", id).eq("user_id", uid).maybeSingle();
  if (!atual || atual.status === "cancelado" || atual.status === "vigente") {
    return NextResponse.json({ error: "Não foi possível assinar (já assinado?)." }, { status: 400 });
  }
  const { data: row, error } = await db.from("contratos")
    .update({
      // Contratante já assinou antes → as duas partes prontas = em vigor.
      status: atual.contratante_assinatura_em ? "vigente" : "assinado",
      assinatura_nome: parsed.data.assinatura_nome,
      assinatura_img: parsed.data.assinatura_img,
      assinatura_em: now,
      updated_at: now,
    })
    .eq("id", id).eq("user_id", uid)
    .is("assinatura_em", null) // assina a parte dele uma vez só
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
