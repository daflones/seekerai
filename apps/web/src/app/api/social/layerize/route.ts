import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { BillingError, reserveCredits } from "@/lib/social/jobs";
import { extractArtLayers } from "@/lib/social/artgen";
import { resolveDocCaps } from "@/lib/social/editor/capabilities";
import { sniffImageMime, type ArtLayer, type ArtSpec } from "@/lib/social/layers";

// "Tornar editável": roda o Ideogram Layerize sobre a arte gerada por
// modelo de imagem (engine "gen") e guarda a versão editável em
// meta.spec_editavel — a arte original NUNCA é sobrescrita.
// Cobrado como 1 crédito de social_post (custo externo real do Layerize).

const BUCKET = "site-assets";

const schema = z.object({ postId: z.string().uuid() });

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
  const caps = resolveDocCaps(post);
  if (meta.spec_editavel) {
    return NextResponse.json({ post }, { headers: { "Cache-Control": "no-store" } });
  }
  // "protected": extração poderia alterar refs oficiais — edita direto.
  if (caps.kind === "protected") {
    return NextResponse.json({
      error: "Esta arte contém imagens protegidas — a extração poderia alterá-las. Edite as camadas diretamente.",
    }, { status: 409 });
  }
  if (!caps.canLayerize) {
    return NextResponse.json({ post }, { headers: { "Cache-Control": "no-store" } }); // já é editável
  }
  const artUrl = Array.isArray(post.images) ? post.images[0] : null;
  if (!artUrl) return NextResponse.json({ error: "Arte original ausente." }, { status: 409 });

  const requestRef = crypto.randomUUID();
  try {
    await reserveCredits(admin, {
      userId: session.user.id, action: "social_post",
      businessRef: String(post.workspace_id), requestRef,
    });
  } catch (e) {
    if (e instanceof BillingError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    throw e;
  }

  try {
    // Bytes da arte → provedor de extração configurado (ideogram |
    // engine_light | engine_full | vision — social_layer_provider).
    const res = await fetch(artUrl, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error("download");
    const buf = Buffer.from(await res.arrayBuffer());
    const ct = (res.headers.get("content-type") ?? "image/png").split(";")[0];
    const lz = await extractArtLayers(buf, ct);
    if (!lz || (!lz.baseImageUrl && !lz.texts.length && !lz.rasterLayers?.length)) {
      await admin.rpc("refund_credit_action", {
        p_user: session.user.id, p_request_ref: requestRef,
      });
      return NextResponse.json({
        error: "Conversão indisponível — configure IDEOGRAM_API_KEY ou o LAYER_ENGINE_URL.",
      }, { status: 503 });
    }

    const uploadB64 = async (b64: string, tag: string): Promise<string | null> => {
      // MIME pela assinatura real — provedores às vezes mandam JPEG
      // rotulado de PNG e o satori não decodifica o rótulo errado.
      const buf = Buffer.from(b64, "base64");
      const mime = sniffImageMime(buf) ?? "image/png";
      const ext = mime === "image/jpeg" ? "jpg" : mime === "image/webp" ? "webp" : "png";
      const path = `social/${session.user.id}/layerize/${post.id}-${tag}.${ext}`;
      const { error: upErr } = await admin.storage.from(BUCKET)
        .upload(path, buf, { contentType: mime, upsert: true });
      return upErr ? null : admin.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    };

    // Base sem textos (data: → sobe pro bucket).
    let baseUrl = lz.baseImageUrl ?? artUrl;
    if (baseUrl.startsWith("data:")) {
      // Idem: startsWith/indexOf/slice — regex em data URL multi-MB
      // estoura a pilha do motor de regex do V8 (RangeError real).
      const sep = baseUrl.slice(0, 11).toLowerCase() === "data:image/"
        ? baseUrl.indexOf(";base64,", 11) : -1;
      if (sep > 0) baseUrl = (await uploadB64(baseUrl.slice(sep + 8), "base")) ?? baseUrl;
    }

    // Modo completo (Qwen-Image-Layered): camadas RGBA rasterizadas entram
    // como camadas de imagem nomeadas — NÃO como textos editáveis.
    const rasterLayers: ArtLayer[] = [];
    if (lz.rasterLayers?.length) {
      for (const [i, rl] of lz.rasterLayers.entries()) {
        const url = await uploadB64(rl.imageB64, `layer${i}`);
        if (url) rasterLayers.push({
          id: `rl${i}`, type: "image", src: url, x: 0, y: 0, w: 100, h: 100,
          fit: "contain", name: rl.name, locked: false,
        });
      }
    }

    const { w: W } = { w: 1080 }; // canvas base do editor
    const layers: ArtLayer[] = rasterLayers.length
      ? rasterLayers
      : [{ id: "art0", type: "image", src: baseUrl, x: 0, y: 0, w: 100, h: 100, fit: "cover", locked: true, name: "Base sem texto" }];
    for (const [i, t] of lz.texts.entries()) {
      const role = ["brand", "kicker", "title", "subtitle", "body", "badge", "cta", "foot"]
        .includes(String(t.role)) ? t.role as ArtLayer["role"] : "body";
      layers.push({
        id: `lt${i}`, type: "text", role, text: t.text,
        x: t.x, y: t.y, w: Math.min(95, t.w),
        size: t.size ? Math.max(10, t.size * (W / 1080)) : 32,
        weight: t.weight ?? 600, color: t.color ?? "#ffffff",
        align: (t.align as ArtLayer["align"]) ?? "left",
        conf: t.conf, aiEdit: true,
      });
    }
    const specEditavel: ArtSpec = {
      v: 1, slides: [{ layers }],
      palette: (post.spec as ArtSpec | null)?.palette ?? { bg: "#171226", fg: "#f6f1ff", accent: "#ffc36b" },
    };

    const { data: updated } = await admin.from("social_posts").update({
      meta: {
        ...meta, layerized: true, spec_editavel: specEditavel,
        layerize_texts: lz.texts.length,
        layer_provider: lz.provider,
        layer_warnings: lz.warnings.slice(0, 6),
      },
    }).eq("id", post.id).select("*").single();
    return NextResponse.json({ post: updated ?? post }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    await admin.rpc("refund_credit_action", {
      p_user: session.user.id, p_request_ref: requestRef,
    }).then(() => undefined, () => undefined);
    return NextResponse.json({ error: "A conversão falhou — tente novamente." }, { status: 500 });
  }
}
