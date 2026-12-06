import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { runCopilot } from "@/lib/social/editor/copilot";
import { loadBrandCtx } from "@/lib/social/editor/context";
import { artElementSchema } from "@/lib/social/editor/schema";
import { sanitizeSpec } from "@/lib/social/layers";

// Design Copilot — chat que devolve comandos tipados sobre o spec
// enviado pelo cliente + roteamento generativo quando o pedido exige
// novos pixels. Edições locais são gratuitas para o usuário (o
// copiloto prefere modelos gratuitos); o generativo é cobrado pelo
// fluxo de edição existente no momento do dispatch.
// O spec NÃO é persistido aqui — o cliente aplica os comandos como
// transação undoável e salva pelo PUT normal (que já versiona).

const schema = z.object({
  postId: z.string().uuid(),
  spec: z.unknown(),
  slideIdx: z.number().int().min(0).max(9).default(0),
  // Seleção atual: camada real × elemento detectado são coisas
  // diferentes — o copiloto precisa dos dois contextos (§30).
  selecao: z.object({
    layerId: z.string().max(60).nullish(),
    layerNome: z.string().max(120).nullish(),
    elementId: z.string().max(60).nullish(),
    elementNome: z.string().max(120).nullish(),
  }).nullish(),
  mensagem: z.string().min(1).max(1200),
  elementos: z.array(artElementSchema).max(40).optional(),
  historico: z.array(z.object({
    de: z.enum(["u", "a"]), txt: z.string().max(600),
  })).max(12).optional(),
});

export async function POST(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const limit = await authRateLimit("app-action", session.user.id, request.headers);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Aguarde antes de tentar novamente." }, { status: 429 });
  }

  const spec = sanitizeSpec(parsed.data.spec);
  if (!spec) return NextResponse.json({ error: "Spec inválida." }, { status: 400 });

  const admin = createSupabaseAdminClient();
  const { data: post } = await admin.from("social_posts").select("id,workspace_id,spec,meta")
    .eq("id", parsed.data.postId).eq("user_id", session.user.id).maybeSingle();
  if (!post) return NextResponse.json({ error: "Post não encontrado." }, { status: 404 });

  const brand = await loadBrandCtx(admin, post, post.meta as Record<string, unknown> | null)
    .catch(() => undefined);
  const r = await runCopilot({
    spec, slide: parsed.data.slideIdx,
    elementos: parsed.data.elementos,
    selecao: parsed.data.selecao ?? undefined,
    mensagem: parsed.data.mensagem,
    historico: parsed.data.historico,
    brand,
  });
  if (!r) {
    return NextResponse.json({ error: "O copiloto não respondeu — tente de novo." }, { status: 503 });
  }
  return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
}
