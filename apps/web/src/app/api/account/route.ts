import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { wipePrefix } from "@/lib/storage-wipe";

const servicoSchema = z.object({
  id: z.string().trim().min(1).max(40),
  nome: z.string().trim().min(2).max(120),
  valor: z.number().min(0).max(9999999),
});

const patchSchema = z.object({
  nome: z.string().trim().min(2, "Informe um nome válido.").max(60).optional(),
  documento: z.string().trim().max(20).nullable().optional(),
  razao_social: z.string().trim().max(160).nullable().optional(),
  servicos: z.array(servicoSchema).max(50).optional(),
}).refine((d) => d.nome || d.documento !== undefined || d.razao_social !== undefined || d.servicos !== undefined,
  { message: "Nada para atualizar." });

function docDigits(v: string | null | undefined) {
  return (v ?? "").replace(/\D/g, "");
}

async function guard(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return { error: NextResponse.json({ error: "Origem não permitida." }, { status: 403 }) };
  }
  const session = await verifiedSession();
  if (!session) {
    return { error: NextResponse.json({ error: "Entre novamente." }, { status: 401 }) };
  }
  return { session };
}

/** Atualiza nome e dados de contrato (CPF/CNPJ, razão social, serviços). */
export async function PATCH(request: NextRequest) {
  const ctx = await guard(request);
  if (ctx.error) return ctx.error;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos." }, { status: 400 });
  }
  const d = parsed.data;
  const update: Record<string, unknown> = {};
  if (d.nome) update.nome = d.nome;
  if (d.documento !== undefined) {
    const digits = docDigits(d.documento);
    if (digits && digits.length !== 11 && digits.length !== 14) {
      return NextResponse.json({ error: "CPF/CNPJ inválido — 11 ou 14 dígitos." }, { status: 400 });
    }
    update.documento = digits || null;
  }
  if (d.razao_social !== undefined) update.razao_social = d.razao_social || null;
  if (d.servicos !== undefined) update.servicos = d.servicos;
  const { error } = await ctx.session!.supabase.from("profiles")
    .update(update).eq("id", ctx.session!.user.id);
  if (error) {
    return NextResponse.json({ error: "Não foi possível salvar." }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}

/**
 * Exclui a conta de verdade: remove o usuário do auth — todas as tabelas
 * com user_id fazem cascade (leads, sites, créditos, assinaturas, tickets…).
 */
export async function DELETE(request: NextRequest) {
  const ctx = await guard(request);
  if (ctx.error) return ctx.error;
  const session = ctx.session!;
  const limit = await authRateLimit("account-delete", session.user.id, request.headers);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Aguarde antes de tentar de novo." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } });
  }
  const admin = createSupabaseAdminClient();

  // O cascade cobre as linhas do banco; os arquivos no Storage ficariam
  // órfãos — varre os buckets antes de derrubar a conta:
  //   studio-refs/<uid>/…      uploads do Estúdio e refs de site
  //   site-assets/<slug>/…     imagens dos sites publicados do usuário
  const { data: slugs } = await admin.from("sites")
    .select("slug").eq("owner_id", session.user.id);
  try {
    await wipePrefix(admin, "studio-refs", session.user.id);
    for (const { slug } of slugs ?? []) {
      await wipePrefix(admin, "site-assets", slug);
    }
  } catch (e) {
    console.error("[account] falha ao limpar storage:", e);
  }

  const { error } = await admin.auth.admin.deleteUser(session.user.id);
  if (error) {
    return NextResponse.json({ error: "Não foi possível excluir agora." }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
