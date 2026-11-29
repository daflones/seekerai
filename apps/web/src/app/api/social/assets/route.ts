import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

// Biblioteca de assets da marca: registra uploads (o arquivo sobe por
// /api/studio/upload) com finalidade e permissão de modificação por IA.

const postSchema = z.object({
  workspaceId: z.string().uuid(),
  url: z.string().url().max(2000),
  tipo: z.enum(["imagem", "logo", "referencia", "arte", "gerada", "video"]).default("imagem"),
  origem: z.enum(["upload", "instagram", "ia", "site", "render"]).default("upload"),
  finalidade: z.enum(["elemento", "referencia", "composicao", "iluminacao",
    "identidade", "produto", "decidir"]).default("decidir"),
  permite_ia: z.boolean().default(false),
  nome: z.string().max(200).optional(),
});

const patchSchema = z.object({
  id: z.string().uuid(),
  finalidade: z.enum(["elemento", "referencia", "composicao", "iluminacao",
    "identidade", "produto", "decidir"]).optional(),
  permite_ia: z.boolean().optional(),
  nome: z.string().max(200).optional(),
});

const deleteSchema = z.object({ id: z.string().uuid() });

export async function GET(request: NextRequest) {
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const ws = request.nextUrl.searchParams.get("workspaceId");
  if (!ws) return NextResponse.json({ error: "workspaceId ausente." }, { status: 400 });
  const { data } = await createSupabaseAdminClient().from("social_assets")
    .select("*").eq("workspace_id", ws).eq("user_id", session.user.id)
    .order("created_at", { ascending: false }).limit(200);
  return NextResponse.json({ assets: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}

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
  const { data, error } = await admin.from("social_assets").insert({
    workspace_id: parsed.data.workspaceId, user_id: session.user.id,
    url: parsed.data.url, tipo: parsed.data.tipo, origem: parsed.data.origem,
    finalidade: parsed.data.finalidade, permite_ia: parsed.data.permite_ia,
    nome: parsed.data.nome,
  }).select("id").single();
  if (error || !data) return NextResponse.json({ error: "Falha ao salvar o material." }, { status: 500 });
  return NextResponse.json({ assetId: data.id }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const patch: Record<string, unknown> = {};
  if (parsed.data.finalidade) patch.finalidade = parsed.data.finalidade;
  if (parsed.data.permite_ia !== undefined) patch.permite_ia = parsed.data.permite_ia;
  if (parsed.data.nome !== undefined) patch.nome = parsed.data.nome;
  const { error } = await createSupabaseAdminClient().from("social_assets")
    .update(patch).eq("id", parsed.data.id).eq("user_id", session.user.id);
  if (error) return NextResponse.json({ error: "Material não encontrado." }, { status: 404 });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const parsed = deleteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const { error } = await createSupabaseAdminClient().from("social_assets")
    .delete().eq("id", parsed.data.id).eq("user_id", session.user.id);
  if (error) return NextResponse.json({ error: "Material não encontrado." }, { status: 404 });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
