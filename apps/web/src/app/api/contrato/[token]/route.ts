import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { authRateLimit } from "@/lib/auth/rate-limit";

const signSchema = z.object({
  assinatura_nome: z.string().trim().min(3).max(120),
  assinatura_img: z.string().startsWith("data:image/png").max(200_000).optional(),
});

/** Assinatura da CONTRATANTE via link público — identificada pelo share_token. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const limit = await authRateLimit("contrato-sign", token, request.headers);
  if (!limit.allowed) return NextResponse.json({ error: "Aguarde um instante." }, { status: 429 });
  if (!/^[a-f0-9]{32}$/.test(token)) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const parsed = signSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos." }, { status: 400 });
  }

  const db = createSupabaseAdminClient();
  const { data: atual } = await db.from("contratos")
    .select("id,status,assinatura_em,contratante_assinatura_em")
    .eq("share_token", token).maybeSingle();
  if (!atual) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (atual.status === "cancelado") {
    return NextResponse.json({ error: "Contrato cancelado." }, { status: 400 });
  }
  if (atual.contratante_assinatura_em) {
    return NextResponse.json({ error: "Já assinado." }, { status: 400 });
  }

  const now = new Date().toISOString();
  const { data: row, error } = await db.from("contratos")
    .update({
      // Se o prestador já assinou a parte dele, o contrato entra em vigor.
      status: atual.assinatura_em ? "vigente" : "assinado",
      contratante_assinatura_nome: parsed.data.assinatura_nome,
      contratante_assinatura_img: parsed.data.assinatura_img ?? null,
      contratante_assinatura_em: now,
      updated_at: now,
    })
    .eq("id", atual.id)
    .is("contratante_assinatura_em", null)
    .select("id,status,contratante_assinatura_em").maybeSingle();

  if (error || !row) return NextResponse.json({ error: "Não foi possível assinar." }, { status: 400 });
  return NextResponse.json({ ok: true, contrato: row });
}
