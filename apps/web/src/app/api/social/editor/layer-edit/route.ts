import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { BillingError, reserveCredits } from "@/lib/social/jobs";
import { editArtImage, type ArtMode } from "@/lib/social/artgen";
import { sanitizeSpec, type ArtLayer } from "@/lib/social/layers";
import { fetchImageBytes, uploadEditorAsset } from "@/lib/social/editor/storage";
import { pushEdit, pushVersion } from "@/lib/social/editor/versioning";

// Edição generativa isolada por camada — "editar esta imagem com IA"
// sem regenerar a arte inteira. Aplica editArtImage sobre o src da
// camada raster e troca o src pela nova versão (camada e arte
// achatada versionadas). A instrução é ancorada na camada — o modelo
// só recebe a imagem da camada, não a arte toda.
// Só camadas de imagem; texto/forma editam-se nativamente.
// Cobra 1 crédito social_post.

const schema = z.object({
  postId: z.string().uuid(),
  layerId: z.string().min(1).max(60),
  instrucao: z.string().min(3).max(800),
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

  const admin = createSupabaseAdminClient();
  const { data: post } = await admin.from("social_posts").select("*")
    .eq("id", parsed.data.postId).eq("user_id", session.user.id).maybeSingle();
  if (!post) return NextResponse.json({ error: "Post não encontrado." }, { status: 404 });

  const meta = (post.meta ?? {}) as Record<string, unknown>;
  const spec = sanitizeSpec(meta.spec_editavel ?? post.spec);
  if (!spec) {
    return NextResponse.json({ error: "Este post não tem camadas editáveis." }, { status: 409 });
  }
  let target: ArtLayer | undefined;
  let slideIdx = 0;
  for (const [i, s] of spec.slides.entries()) {
    const l = s.layers.find((x) => x.id === parsed.data.layerId);
    if (l) { target = l; slideIdx = i; break; }
  }
  if (!target || target.type !== "image" || !target.src) {
    return NextResponse.json({ error: "Só camadas de imagem aceitam edição generativa isolada." }, { status: 409 });
  }

  const requestRef = crypto.randomUUID();
  try {
    await reserveCredits(admin, {
      userId: session.user.id, action: "social_post",
      businessRef: String(post.workspace_id), requestRef,
    });
  } catch (e) {
    if (e instanceof BillingError) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }

  const refund = () => admin.rpc("refund_credit_action", {
    p_user: session.user.id, p_request_ref: requestRef,
  }).then(() => undefined, () => undefined);

  try {
    // Garante que o src é baixável (data URL → bucket).
    let src = target.src;
    if (src.startsWith("data:")) {
      const buf = await fetchImageBytes(src);
      src = buf ? (await uploadEditorAsset(admin, session.user.id, post.id, buf, `src-${target.id}`)) ?? src : src;
    }
    const modo: ArtMode = "essencial";
    const gen = await editArtImage(src, parsed.data.instrucao, [], modo, { frame: "pontual" });
    if (!gen) {
      await refund();
      return NextResponse.json({ error: "A edição da camada falhou — tente novamente." }, { status: 503 });
    }
    let newSrc = gen.url;
    if (newSrc.startsWith("data:")) {
      const sep = newSrc.indexOf(";base64,");
      newSrc = sep > 0
        ? (await uploadEditorAsset(admin, session.user.id, post.id, newSrc.slice(sep + 8), `le-${target.id}-${Date.now().toString(36)}`)) ?? newSrc
        : newSrc;
    }

    target.src = newSrc;
    target.name = target.name ? `${target.name} (editada)` : "Camada editada";
    const newMeta = { ...meta };
    newMeta.spec_editavel = spec;
    newMeta.versoes = pushVersion(meta,
      { imagens: post.images, spec: post.spec ?? null, criado_em: post.created_at },
      { imagens: post.images, spec, origem: "edicao_camada", modelo: gen.modelo, instrucao: parsed.data.instrucao.slice(0, 200) });
    newMeta.versao_atual = (newMeta.versoes as unknown[]).length - 1;
    newMeta.edicoes = pushEdit(meta, {
      instrucao: parsed.data.instrucao.slice(0, 400), modo: "edicao_camada",
      modelo: gen.modelo, custo_usd: gen.costUsd ?? null,
      resultado: newSrc, camada: target.id, slide: slideIdx,
    });

    const { data: updated } = await admin.from("social_posts")
      .update({ meta: newMeta }).eq("id", post.id).select("*").single();
    return NextResponse.json({ post: updated ?? post, spec },
      { headers: { "Cache-Control": "no-store" } });
  } catch {
    await refund();
    return NextResponse.json({ error: "A edição da camada falhou — tente novamente." }, { status: 500 });
  }
}
