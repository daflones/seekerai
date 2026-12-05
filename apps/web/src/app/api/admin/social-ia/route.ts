import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { chatText, getSecret, parseJson, visionDescribe } from "@/lib/social/ai";
import { editArtImage, genArtImage, layerProvidersStatus, parseReviewV3, reviewPromptV3, type ArtMode } from "@/lib/social/artgen";
import { runArtLab, runUcfGenerate, runUcfPreview, uploadDataUrl } from "@/lib/social/pipeline";
import { findUcfSnapshot, markUcfSnapshotConsumed, type UcfPreviewEntry } from "@/lib/social/ucf-engine";
import { igHandle, igMedia } from "@/lib/social/instagram";
import { loadDesignLibrary } from "@/lib/social/reflibrary";

// Painel "Social Studio — Inteligência Artificial": configurações do motor
// visual (modelos, limites, prompts), testes de integração e laboratório
// comparativo. Credenciais nunca saem do backend — só status booleano.

const SETTING_KEYS = [
  "social_prompt_v",
  "social_eval_mode", "social_refine_mode", "social_max_refines", "social_eval_pos_refino",
  "social_max_attempts", "social_quality_target", "social_max_refs",
  "social_img_essencial", "social_img_premium", "social_img_avancado",
  "social_modelo_ad", "social_modelo_copy", "social_modelo_review",
  "social_modelo_edicao", "social_ad_prompt_extra", "social_negative_prompt",
  "social_review_prompt_extra", "social_lab_max_usd",
  "social_layer_provider", "social_reflib", "social_reflib_max", "social_design_refs",
  "social_ucf_accounts",
] as const;

const KNOWN_IMG_MODELS = [
  "openai/gpt-image-2.6-sunburst", "openai/gpt-image-2.6-flare",
  "google/gemini-3-pro-image", "google/gemini-nano-banana-2.1",
  "google/gemini-3.1-flash-image", "google/gemini-3.1-flash-lite-image",
  "openai/gpt-5-image", "openai/gpt-5-image-mini", "openai/gpt-image-2",
  "ideogram/4.6",
];

// Custo médio estimado por imagem (USD) p/ a estimativa do laboratório.
const COST_EST: [RegExp, number][] = [
  [/gpt-image-2\.6-sunburst/, 0.13], [/gpt-image-2\.6-flare/, 0.05],
  [/gemini-3-pro-image/, 0.14], [/gpt-5-image(?!-mini)/, 0.08],
  [/gpt-5-image-mini/, 0.05], [/gemini-3\.1-flash-image/, 0.07],
  [/nano-banana/, 0.04], [/flash-lite-image/, 0.035], [/ideogram/, 0.06],
];
const estCost = (m: string) => COST_EST.find(([r]) => r.test(m))?.[1] ?? 0.05;

// §4/§6 — controles independentes de referências do laboratório UCF.
const refsCfgSchema = z.object({
  ig: z.enum(["auto", "off"]).optional(),
  assets: z.boolean().optional(),
  manual: z.array(z.object({
    url: z.string().max(1200), permite_ia: z.boolean().optional(),
  })).max(4).optional(),
  profs: z.enum(["auto", "off", "pin"]).optional(),
  profUrls: z.array(z.string().max(1200)).max(3).optional(),
  typoSpec: z.boolean().optional(),
  zero: z.boolean().optional(),
});

const postSchema = z.discriminatedUnion("acao", [
  z.object({
    acao: z.literal("salvar"),
    settings: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
  }),
  z.object({
    acao: z.literal("testar"),
    tipo: z.enum(["conexao", "modelo"]),
    modelo: z.string().max(120).optional(),
  }),
  z.object({
    acao: z.literal("lab"),
    workspaceId: z.string().uuid(),
    formato: z.enum(["feed", "portrait", "story", "carousel", "reels_cover"]).default("feed"),
    modelos: z.array(z.string().max(120)).min(1).max(6),
    prompt: z.string().max(4000).optional(),
    direcao: z.string().max(500).optional(),
    // pipeline = fluxo normal (copy+AD) · direct = Direct Creative
    // (AD só intenção) · benchmark = prompt natural direto ao modelo.
    // ucf = Universal Creative Framework automático · ucf_fixture =
    // criativo fixo do benchmark (testa só o builder, sem planner).
    modo: z.enum(["pipeline", "direct", "benchmark", "intent", "ucf", "ucf_fixture"]).default("pipeline"),
    // §9 — refs fixadas na ordem exata (teste controlado).
    ref_urls: z.array(z.string().max(1200)).max(6).optional(),
    refs_cfg: refsCfgSchema.optional(),
    confirmar: z.boolean().optional(),
  }),
  z.object({
    // Preview Creative Prompt (§20 UCF) — monta o prompt sem gerar
    // imagem. Sem `confirmar`: retorna só a estimativa de custo.
    acao: z.literal("ucf_preview"),
    workspaceId: z.string().uuid(),
    formato: z.enum(["feed", "portrait", "story", "carousel", "reels_cover"]).default("feed"),
    prompt: z.string().max(4000).optional(),
    direcao: z.string().max(500).optional(),
    fixture: z.boolean().optional(),   // criativo fixo do benchmark — zero chamada paga
    // §9 — refs fixadas na ordem exata (teste controlado); sem elas,
    // a seleção automática decide.
    ref_urls: z.array(z.string().max(1200)).max(6).optional(),
    refs_cfg: refsCfgSchema.optional(),
    confirmar: z.boolean().optional(),
  }),
  z.object({
    // "Gerar com este prompt" (§10) — reutiliza o snapshot do preview
    // sem executar o planner novamente. Revalida contexto antes.
    acao: z.literal("ucf_gerar"),
    workspaceId: z.string().uuid(),
    snapshotId: z.string().max(80),
    modelo: z.string().max(120).optional(),
    // §6 — experimento controlado: mesmo planejamento, outras refs.
    ref_urls: z.array(z.string().max(1200)).max(6).optional(),
    refs_cfg: refsCfgSchema.optional(),
    confirmar: z.boolean().optional(),
  }),
  // §3/§5 — galeria do laboratório: IG cacheado (cats/score/desc),
  // Creative Reference Library aprovada e assets manuais do espaço.
  z.object({
    acao: z.literal("lab_refs"),
    workspaceId: z.string().uuid(),
  }),
  // §4 — upload de referências manuais do lab (storage, não vira asset).
  z.object({
    acao: z.literal("lab_upload"),
    workspaceId: z.string().uuid(),
    imagens: z.array(z.string().max(7_000_000)).min(1).max(4),
  }),
  z.object({
    acao: z.literal("padrao"),
    tier: z.enum(["essencial", "premium", "avancado"]),
    modelo: z.string().max(120),
  }),
  z.object({ acao: z.literal("posts"), workspaceId: z.string().uuid() }),
  // Motor de produção por espaço (preferencias.settings.social_engine) —
  // autorização do UCF é por lead; exige conta em social_ucf_accounts.
  z.object({
    acao: z.literal("ws_engine"),
    workspaceId: z.string().uuid(),
    engine: z.enum(["v4", "intent", "ucf"]),
  }),
  z.object({
    acao: z.literal("refs_listar"),
    status: z.enum(["pendente", "aprovada", "inativa"]).optional(),
    polaridade: z.enum(["positiva", "negativa"]).optional(),
    q: z.string().max(120).optional(),
  }),
  z.object({
    acao: z.literal("refs_upload"),
    imagens: z.array(z.string().max(7_000_000)).min(1).max(10),
  }),
  z.object({
    acao: z.literal("refs_editar"),
    id: z.string().uuid(),
    patch: z.record(z.string(), z.unknown()),
  }),
  z.object({ acao: z.literal("refs_excluir"), id: z.string().uuid() }),
  z.object({ acao: z.literal("avaliar"), postId: z.string().uuid(), confirmar: z.boolean().optional() }),
  z.object({ acao: z.literal("refinar"), postId: z.string().uuid(), confirmar: z.boolean().optional() }),
  z.object({ acao: z.literal("refinar_exec"), postId: z.string().uuid(), confirmar: z.boolean().optional() }),
]);

async function requireAdmin() {
  const session = await verifiedSession();
  if (!session) return { error: NextResponse.json({ error: "Entre novamente." }, { status: 401 }) };
  if (!session.profile || session.profile.role !== "admin") {
    return { error: NextResponse.json({ error: "Acesso administrativo necessário." }, { status: 403 }) };
  }
  return { session };
}

async function orBalance(): Promise<{ ok: boolean; creditos?: number }> {
  const key = await getSecret("OPENROUTER_API_KEY");
  if (!key) return { ok: false };
  const res = await fetch("https://openrouter.ai/api/v1/key", {
    headers: { Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(12_000),
  }).catch(() => null);
  if (!res?.ok) return { ok: false };
  const j = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  const d = j?.data as Record<string, unknown> | undefined;
  const lim = typeof d?.limit === "number" ? d.limit : null;
  const use = typeof d?.usage === "number" ? d.usage : null;
  return { ok: true, creditos: lim != null && use != null ? +(lim - use).toFixed(2) : undefined };
}

async function settingGet(admin: ReturnType<typeof createSupabaseAdminClient>, key: string) {
  const { data } = await admin.from("app_settings").select("value").eq("key", key).maybeSingle();
  return data?.value;
}

async function settingPut(
  session: NonNullable<Awaited<ReturnType<typeof verifiedSession>>>,
  key: string, value: unknown,
) {
  await session.supabase.rpc("configure_app_setting", {
    p_key: key, p_value: typeof value === "string" ? value : JSON.stringify(value),
    p_reason: `Configuração ${key} ajustada pelo painel Social IA.`,
  });
}

export async function GET() {
  const { session, error } = await requireAdmin();
  if (error) return error;
  const admin = createSupabaseAdminClient();

  const [settingsRows, or, ideogramKey, wsRows, labRuns, layerProviders] = await Promise.all([
    session.supabase.from("app_settings").select("key,value").in("key", [...SETTING_KEYS]),
    orBalance(),
    getSecret("IDEOGRAM_API_KEY"),
    admin.from("social_workspaces").select("id,nome,status,user_id,preferencias").order("created_at", { ascending: false }).limit(50),
    settingGet(admin, "social_lab_runs"),
    layerProvidersStatus(),
  ]);

  const settings: Record<string, unknown> = {};
  for (const r of (settingsRows.data ?? []) as { key: string; value: unknown }[]) {
    settings[r.key] = r.value;
  }

  return NextResponse.json({
    status: {
      openrouter: or.ok ? "conectado" : "ausente",
      openrouter_saldo: or.creditos ?? null,
      gpt_image: or.ok ? "disponível" : "desconhecido",
      gemini: or.ok ? "disponível" : "desconhecido",
      ideogram: ideogramKey ? "configurado" : "aguardando configuração",
    },
    layer_providers: layerProviders,
    settings,
    modelos: KNOWN_IMG_MODELS,
    workspaces: (wsRows.data ?? []).map((w: Record<string, unknown>) => ({
      id: w.id, nome: w.nome, status: w.status, user_id: w.user_id,
      engine: ((w.preferencias as Record<string, unknown> | null)?.settings as Record<string, unknown> | undefined)?.social_engine ?? "v4",
    })),
    lab_runs: Array.isArray(labRuns) ? labRuns : [],
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const { session, error } = await requireAdmin();
  if (error) return error;
  const parsed = postSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const limit = await authRateLimit("admin-social-ia", session.user.id, request.headers);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Aguarde antes de tentar novamente." }, { status: 429 });
  }
  const admin = createSupabaseAdminClient();
  const body = parsed.data;

  if (body.acao === "salvar") {
    for (const [k, v] of Object.entries(body.settings)) {
      if (!(SETTING_KEYS as readonly string[]).includes(k)) continue;
      await settingPut(session, k, v);
    }
    return NextResponse.json({ message: "Configurações salvas." }, { headers: { "Cache-Control": "no-store" } });
  }

  if (body.acao === "padrao") {
    const key = `social_img_${body.tier}`;
    const atual = String(await settingGet(admin, key) ?? "");
    const rest = atual.split(",").map((x) => x.trim()).filter((x) => x && x !== body.modelo);
    await settingPut(session, key, [body.modelo, ...rest].join(","));
    return NextResponse.json({ message: `Modelo padrão do modo ${body.tier} atualizado.` }, { headers: { "Cache-Control": "no-store" } });
  }

  if (body.acao === "testar") {
    if (body.tipo === "conexao") {
      const [or, ideogramKey] = await Promise.all([orBalance(), getSecret("IDEOGRAM_API_KEY")]);
      return NextResponse.json({
        resultado: {
          openrouter: or.ok ? `conectado${or.creditos != null ? ` — saldo US$ ${or.creditos}` : ""}` : "sem chave ou indisponível",
          ideogram: ideogramKey ? "chave configurada" : "aguardando configuração",
        },
      }, { headers: { "Cache-Control": "no-store" } });
    }
    const modelo = body.modelo ?? "google/gemini-3.1-flash-lite-image";
    const t0 = Date.now();
    const gen = await genArtImage(
      "Simple 1:1 test image: flat violet circle on dark background, no text.",
      [], "essencial", { aspect: "1:1", candidates: [modelo] },
    );
    return NextResponse.json({
      resultado: gen
        ? { modelo: gen.modelo, ok: true, tempoMs: Date.now() - t0, custo_usd: gen.costUsd }
        : { modelo, ok: false, erro: "modelo não retornou imagem" },
    }, { headers: { "Cache-Control": "no-store" } });
  }

  // ── Creative Reference Library — curadoria administrativa ──
  if (body.acao === "refs_listar") {
    let q = admin.from("social_design_refs").select("*")
      .order("created_at", { ascending: false }).limit(300);
    if (body.status) q = q.eq("status", body.status);
    if (body.polaridade) q = q.eq("polaridade", body.polaridade);
    const { data, error } = await q;
    if (error) return NextResponse.json({ error: "Falha ao listar referências." }, { status: 500 });
    const needle = (body.q ?? "").toLowerCase().trim();
    const rows = (data ?? []).filter((r: Record<string, unknown>) => !needle
      || String(r.nome ?? "").toLowerCase().includes(needle)
      || (Array.isArray(r.nichos) && (r.nichos as string[]).some((n) => n.toLowerCase().includes(needle)))
      || (Array.isArray(r.linguagem) && (r.linguagem as string[]).some((n) => n.toLowerCase().includes(needle))));
    return NextResponse.json({ refs: rows }, { headers: { "Cache-Control": "no-store" } });
  }

  if (body.acao === "refs_upload") {
    // Upload em lote: imagem → site-assets/design-lib/{id} + linha
    // 'pendente' (metadados editados/aprovados depois na galeria).
    const criados: { id: string; arquivo: string }[] = [];
    for (const img of body.imagens) {
      const id = crypto.randomUUID();
      const url = await uploadDataUrl(admin, img, `design-lib/${id}.png`);
      if (!url) continue;
      const { data } = await admin.from("social_design_refs").insert({
        id, nome: `referência ${id.slice(0, 8)}`, arquivo: url,
        origem: "upload_admin", status: "pendente",
      }).select("id,arquivo").single();
      if (data) criados.push(data as { id: string; arquivo: string });
    }
    return NextResponse.json({ criados, total: criados.length },
      { headers: { "Cache-Control": "no-store" } });
  }

  if (body.acao === "refs_editar") {
    // Whitelist de campos editáveis (metadados de catalogação).
    const META_STR = ["nome", "origem", "composicao", "tipografia", "fotografia",
      "cromatica", "nota_interna"] as const;
    const META_ARR = ["nichos", "linguagem", "personalidade", "tipo_conteudo",
      "formato", "elementos", "pontos_fortes", "principios", "evitar"] as const;
    const META_ENUM: Record<string, string[]> = {
      polaridade: ["positiva", "negativa"], status: ["pendente", "aprovada", "inativa"],
      densidade_texto: ["nenhuma", "baixa", "media", "alta"],
      intensidade_grafica: ["nenhuma", "baixa", "media", "alta"],
      humanizacao: ["ausente", "sutil", "protagonista"],
      cta: ["ausente", "discreto", "destaque"],
    };
    const patch: Record<string, unknown> = {};
    for (const k of META_STR) {
      if (k in body.patch) patch[k] = String(body.patch[k] ?? "").slice(0, 800);
    }
    for (const k of META_ARR) {
      if (k in body.patch) {
        patch[k] = (Array.isArray(body.patch[k]) ? body.patch[k] as unknown[] : [])
          .map((x) => String(x).slice(0, 80)).filter(Boolean).slice(0, 20);
      }
    }
    for (const [k, allowed] of Object.entries(META_ENUM)) {
      if (k in body.patch && allowed.includes(String(body.patch[k]))) patch[k] = String(body.patch[k]);
    }
    if (!Object.keys(patch).length) {
      return NextResponse.json({ error: "Nenhum campo editável enviado." }, { status: 400 });
    }
    await admin.from("social_design_refs").update(patch).eq("id", body.id);
    return NextResponse.json({ message: "Referência atualizada." }, { headers: { "Cache-Control": "no-store" } });
  }

  if (body.acao === "refs_excluir") {
    const { data: row } = await admin.from("social_design_refs")
      .select("arquivo").eq("id", body.id).maybeSingle();
    await admin.from("social_design_refs").delete().eq("id", body.id);
    const path = typeof row?.arquivo === "string" ? row.arquivo.split("/object/public/site-assets/")[1] : null;
    if (path) await admin.storage.from("site-assets").remove([path]).catch(() => {});
    return NextResponse.json({ message: "Referência excluída." }, { headers: { "Cache-Control": "no-store" } });
  }

  if (body.acao === "posts") {
    const { data } = await admin.from("social_posts")
      .select("id,images,objetivo,status,created_at,meta")
      .eq("workspace_id", body.workspaceId)
      .order("created_at", { ascending: false }).limit(15);
    return NextResponse.json({
      posts: (data ?? []).map((p: Record<string, unknown>) => {
        const m = (p.meta ?? {}) as Record<string, unknown>;
        return {
          id: p.id, objetivo: p.objetivo, status: p.status, created_at: p.created_at,
          imagem: Array.isArray(p.images) ? (p.images as string[])[0] : null,
          prompt_v: m.prompt_v ?? null, nota: m.nota ?? m.avaliacao ?? null,
          avaliacao_humana: m.avaliacao_humana ?? null,
          revisao_manual: m.revisao_manual ?? null,
        };
      }),
    }, { headers: { "Cache-Control": "no-store" } });
  }

  if (body.acao === "ws_engine") {
    // Motor de produção por espaço — merge em preferencias.settings.
    // "ucf" só tem efeito quando o dono do espaço está autorizado em
    // social_ucf_accounts (verificada no pipeline); demais contas caem
    // para V4 mesmo com o flag marcado.
    const { data: cur } = await admin.from("social_workspaces")
      .select("preferencias,user_id").eq("id", body.workspaceId).maybeSingle();
    if (!cur) return NextResponse.json({ error: "Espaço não encontrado." }, { status: 404 });
    const prefs = (cur.preferencias ?? {}) as Record<string, unknown>;
    const settings = ((prefs.settings ?? {}) as Record<string, unknown>);
    const { error: upErr } = await admin.from("social_workspaces").update({
      preferencias: { ...prefs, settings: { ...settings, social_engine: body.engine } },
    }).eq("id", body.workspaceId);
    if (upErr) return NextResponse.json({ error: "Falha ao gravar o motor." }, { status: 500 });
    const contas = String(await settingGet(admin, "social_ucf_accounts") ?? "");
    const autorizada = body.engine !== "ucf" || contas.split(/[,\s]+/)
      .map((x) => x.trim()).filter(Boolean).includes(String(cur.user_id));
    return NextResponse.json({
      message: autorizada
        ? `Motor de produção definido: ${body.engine}.`
        : `Motor definido como ucf, MAS o dono deste espaço não está em social_ucf_accounts — em produção o engine continuará V4.`,
      engine: autorizada ? body.engine : "v4",
    }, { headers: { "Cache-Control": "no-store" } });
  }

  if (body.acao === "avaliar" || body.acao === "refinar" || body.acao === "refinar_exec") {
    const { data: post } = await admin.from("social_posts")
      .select("id,user_id,workspace_id,formato,tipo,images,objetivo,copy,caption,meta")
      .eq("id", body.postId).maybeSingle();
    if (!post) return NextResponse.json({ error: "Post não encontrado." }, { status: 404 });
    const meta = (post.meta ?? {}) as Record<string, unknown>;
    const artUrl = Array.isArray(post.images) ? (post.images as string[])[0] : null;
    if (!artUrl) return NextResponse.json({ error: "Post sem arte gerada." }, { status: 400 });
    // Referências originais enviadas ao modelo (§3) — reenviadas ao avaliador.
    const refUrls = (Array.isArray(meta.refs_enviadas) ? meta.refs_enviadas as { url?: string }[] : [])
      .map((r) => r.url).filter((u): u is string => typeof u === "string").slice(0, 3);
    const contexto = [
      `Objetivo comercial: ${post.objetivo ?? "—"}`,
      meta.creative_brief ? `Creative Brief: ${JSON.stringify(meta.creative_brief).slice(0, 1200)}` : "",
      meta.ad_briefing ? `Prompt original: ${String(meta.ad_briefing).slice(0, 800)}` : "",
      (meta.ad_fontes as { digest?: string } | null)?.digest
        ? `Tipografia aprovada: ${String((meta.ad_fontes as { digest: string }).digest).slice(0, 500)}` : "",
      (meta.ad_cores as { digest?: string } | null)?.digest
        ? `Paleta aprovada: ${String((meta.ad_cores as { digest: string }).digest).slice(0, 400)}` : "",
      post.copy ? `Copy: ${JSON.stringify(post.copy).slice(0, 600)}` : "",
    ].filter(Boolean).join("\n");

    if (body.acao === "avaliar") {
      if (!body.confirmar) {
        return NextResponse.json({
          estimativa_usd: 0.02,
          contexto: { imagem: artUrl, refs: refUrls, prompt_v: meta.prompt_v ?? null, revisoes: contexto.length },
        }, { headers: { "Cache-Control": "no-store" } });
      }
      const rev = await visionDescribe(
        reviewPromptV3(`Avaliação SOB DEMANDA de arte já gerada — não houve nova geração.\n${contexto}`),
        [artUrl, ...refUrls], 3072,
        (await settingGet(admin, "social_modelo_review")) as string | undefined || undefined, true,
      );
      const parsed = parseReviewV3(rev?.content ?? null);
      const revisao = {
        nota: parsed?.total ?? null, scores: parsed?.scores ?? null,
        strategy: parsed?.strategy ?? null, critical: parsed?.critical ?? [],
        fixes: parsed?.fixes ?? [], raw: rev?.content ?? null,
        modelo: rev?.modelo ?? null, em: new Date().toISOString(),
      };
      await admin.from("social_posts")
        .update({ meta: { ...meta, revisao_manual: revisao } }).eq("id", post.id);
      return NextResponse.json({ revisao }, { headers: { "Cache-Control": "no-store" } });
    }

    if (body.acao === "refinar") {
    // refinar — instruções específicas por dimensão (§4), distingue
    // correção localizada de recomposição. Arte original preservada.
    const base = (meta.revisao_manual ?? null) as { critical?: string[]; fixes?: string[]; scores?: unknown } | null;
    if (!base && !meta.avaliacao) {
      return NextResponse.json({ error: "Avalie a arte primeiro (ação 'avaliar')." }, { status: 400 });
    }
    if (!body.confirmar) {
      return NextResponse.json({ estimativa_usd: 0.01 }, { headers: { "Cache-Control": "no-store" } });
    }
    const res = await chatText({
      system: [
        "Você é um diretor de arte sênior escrevendo INSTRUÇÕES DE REFINAMENTO",
        "para uma peça publicitária já gerada. Receba a avaliação crítica e o",
        "contexto; produza correções ESPECÍFICAS por dimensão — nada genérico",
        "('deixar mais bonito' é proibido). Diferencie: 'localizada' = edição",
        "pontual preservando composição e fotografia; 'recomposicao' = a",
        "estrutura falhou e a peça precisa ser reconstruída. JSON puro:",
        '{"tipo":"localizada|recomposicao","instrucoes":{"tipografia":"...","diagramacao":"...",',
        '"hierarquia":"...","composicao":"...","elementos_graficos":"...","copywriting":"...",',
        '"cores":"...","fotografia":"...","fidelidade_refs":"...","identidade":"...","acabamento":"..."},',
        '"preservar":["o que NÃO pode mudar"],"prompt_edicao":"instrução compilada para o modelo de edição"}',
        "Omita dimensões sem correção necessária.",
      ].join("\n"),
      user: [
        contexto,
        `Avaliação: nota ${base?.scores ? JSON.stringify(base.scores).slice(0, 400) : (meta.avaliacao ?? "—")}`,
        `Falhas críticas: ${(base?.critical ?? []).join("; ") || "—"}`,
        `Correções apontadas: ${(base?.fixes ?? []).join("; ") || "—"}`,
      ].filter(Boolean).join("\n"),
      maxTokens: 1200, prefer: "groq",
    });
    const refinamento = parseJson<Record<string, unknown>>(res?.content);
    if (!refinamento) return NextResponse.json({ error: "O refinamento não saiu — tente novamente." }, { status: 502 });
    const registro = { ...refinamento, base_em: new Date().toISOString(), modelo: res?.modelo ?? null };
    await admin.from("social_posts")
      .update({ meta: { ...meta, refinamento: registro } }).eq("id", post.id);
    return NextResponse.json({ refinamento: registro }, { headers: { "Cache-Control": "no-store" } });
    }

    // refinar_exec — executa a correção visual com o prompt_edicao gerado
    // (§4). Cria um POST NOVO (variação editada): a arte original e suas
    // referências ficam preservadas — nunca há substituição automática.
    if (body.acao === "refinar_exec") {
    const instr = (meta.refinamento ?? null) as { prompt_edicao?: string; preservar?: unknown } | null;
    if (!instr?.prompt_edicao) {
      return NextResponse.json({ error: "Gere as instruções primeiro (ação 'refinar')." }, { status: 400 });
    }
    const tier: ArtMode = (["essencial", "premium", "avancado"] as const)
      .includes(meta.modo as "essencial" | "premium" | "avancado")
      ? meta.modo as ArtMode : "premium";
    const editModel = (await settingGet(admin, "social_modelo_edicao")) as string | null;
    const estimativa = editModel ? estCost(editModel) : estCost("openai/gpt-image-2.6-sunburst");
    if (!body.confirmar) {
      return NextResponse.json({ estimativa_usd: estimativa, modelo: editModel ?? `cadeia ${tier}` },
        { headers: { "Cache-Control": "no-store" } });
    }
    const preservar = Array.isArray(instr.preservar) ? ` Preservar: ${(instr.preservar as unknown[]).join("; ")}.` : "";
    const gen = await editArtImage(artUrl, `${instr.prompt_edicao}${preservar}`, refUrls, tier,
      { candidates: editModel ? [editModel] : undefined });
    if (!gen) return NextResponse.json({ error: "O modelo de edição não retornou imagem." }, { status: 502 });
    const refinedUrl = gen.url.startsWith("http")
      ? gen.url
      : await uploadDataUrl(admin, gen.url, `social/${post.user_id}/refined/${post.id}.png`);
    if (!refinedUrl) return NextResponse.json({ error: "Falha ao salvar a arte refinada." }, { status: 502 });
    const { data: novo, error: insErr } = await admin.from("social_posts").insert({
      user_id: post.user_id, workspace_id: post.workspace_id,
      formato: post.formato, tipo: "avulsa", status: "gerado",
      objetivo: post.objetivo, copy: post.copy, caption: post.caption,
      images: [refinedUrl],
      meta: {
        ...meta, refinado_de: post.id, editado_de: post.id,
        prompt_v: meta.prompt_v ?? null, modo: tier, avaliacao: "pendente",
        custo_usd: gen.costUsd ?? null, modelo: gen.modelo ?? null,
      },
    }).select("id").single();
    if (insErr) return NextResponse.json({ error: "Arte refinada gerada mas não foi possível registrar o post." }, { status: 500 });
    return NextResponse.json({
      refinado: { post_id: novo?.id, imagem: refinedUrl, modelo: gen.modelo, custo_usd: gen.costUsd },
    }, { headers: { "Cache-Control": "no-store" } });
    }
  }

  // lab_refs (§3/§5) — galeria para seleção manual: todas as fotos
  // cacheadas do IG (com cats/score/descrição/motivo de uso recente),
  // Creative Reference Library aprovada e assets manuais do espaço.
  if (body.acao === "lab_refs") {
    const { data: wsR } = await admin.from("social_workspaces")
      .select("id,nome,instagram,lead_id").eq("id", body.workspaceId).maybeSingle();
    if (!wsR) return NextResponse.json({ error: "Espaço não encontrado." }, { status: 404 });
    const handle = igHandle(String(wsR.instagram ?? ""));
    const [{ data: igRow }, { data: leadR }, { data: assetsR }, lib, { data: postsR }, { data: runsRow }] = await Promise.all([
      handle ? admin.from("ig_cache").select("perfil,media,refs").eq("handle", handle).maybeSingle() : Promise.resolve({ data: null }),
      wsR.lead_id ? admin.from("leads").select("instagram").eq("id", wsR.lead_id).maybeSingle() : Promise.resolve({ data: null }),
      admin.from("social_assets").select("url,tipo,finalidade,permite_ia,nome").eq("workspace_id", wsR.id).limit(20),
      loadDesignLibrary(admin).catch(() => ({ positivas: [], negativas: [] })),
      admin.from("social_posts").select("meta").eq("workspace_id", wsR.id)
        .order("created_at", { ascending: false }).limit(8),
      admin.from("app_settings").select("value").eq("key", "social_lab_runs").maybeSingle(),
    ]);
    const recent = new Set<string>();
    for (const p of postsR ?? []) {
      const m = (p.meta && typeof p.meta === "object") ? p.meta as Record<string, unknown> : {};
      for (const u of Array.isArray(m.refs_ig) ? m.refs_ig as unknown[] : []) {
        if (typeof u === "string") recent.add(u);
      }
    }
    for (const r of (Array.isArray(runsRow?.value) ? runsRow.value : []).slice(0, 8) as Record<string, unknown>[]) {
      if (r?.wsId !== wsR.id) continue;
      for (const rr of Array.isArray(r?.refs_enviadas) ? r.refs_enviadas as { url?: string }[] : []) {
        if (typeof rr?.url === "string") recent.add(rr.url);
      }
    }
    const dead = (u: unknown) => typeof u === "string" && /cdninstagram\.com|fbcdn\.net/.test(u);
    const refsCache = ((igRow?.refs ?? {}) as Record<string, { cats?: string[]; q?: number; desc?: string }>);
    const ig = (((igRow?.media as { images?: string[] } | null)?.images) ?? [])
      .filter((u) => !dead(u))
      .map((u) => ({
        url: u,
        cats: refsCache[u]?.cats ?? [],
        score: refsCache[u]?.q ?? null,
        desc: refsCache[u]?.desc ?? null,
        usada_recentemente: recent.has(u),
      }));
    return NextResponse.json({
      ig, ig_handle: handle || igHandle(String(leadR?.instagram ?? "")),
      perfil_foto: igRow?.perfil && !dead((igRow.perfil as { foto?: string }).foto)
        ? (igRow.perfil as { foto?: string }).foto : null,
      design_lib: lib.positivas.map((r) => ({
        id: r.id, url: r.arquivo, nome: r.nome, nichos: r.nichos,
        intensidade: r.intensidade_grafica, uso_count: r.uso_count,
      })),
      assets: (assetsR ?? []).map((a) => ({
        url: a.url, tipo: a.tipo, finalidade: a.finalidade,
        permite_ia: a.permite_ia, nome: a.nome,
      })),
    }, { headers: { "Cache-Control": "no-store" } });
  }

  // lab_upload (§4) — referências manuais do lab: imagens enviadas vão
  // ao storage em pasta do lab; não viram social_assets da marca.
  if (body.acao === "lab_upload") {
    const { data: wsU } = await admin.from("social_workspaces").select("id")
      .eq("id", body.workspaceId).maybeSingle();
    if (!wsU) return NextResponse.json({ error: "Espaço não encontrado." }, { status: 404 });
    const urls: string[] = [];
    for (const [i, img] of body.imagens.entries()) {
      const u = await uploadDataUrl(admin, img,
        `social/lab/${wsU.id}/manual-${Date.now()}-${i}.png`);
      if (u) urls.push(u);
    }
    if (!urls.length) return NextResponse.json({ error: "Não foi possível salvar as imagens." }, { status: 500 });
    return NextResponse.json({ urls }, { headers: { "Cache-Control": "no-store" } });
  }

  // ucf_preview (§20 UCF) — visualiza o prompt ANTES de qualquer
  // geração de imagem. Sem confirmar: só a estimativa da chamada do
  // planner. fixture=true: criativo fixo, zero chamada paga.
  if (body.acao === "ucf_preview") {
    const { data: wsP } = await admin.from("social_workspaces").select("*")
      .eq("id", body.workspaceId).maybeSingle();
    if (!wsP) return NextResponse.json({ error: "Espaço não encontrado." }, { status: 404 });
    const estimativaP = body.fixture ? 0 : 0.045; // planner ~opus-4.8 (~2k in / ~2.5k out)
    if (!body.confirmar) {
      return NextResponse.json({
        estimativa_usd: estimativaP,
        aviso: "Confirme para executar o planner e montar o prompt — NENHUMA imagem será gerada.",
        fixture: Boolean(body.fixture),
      }, { headers: { "Cache-Control": "no-store" } });
    }
    const [{ data: kitP }, { data: diagP }, { data: leadP }] = await Promise.all([
      admin.from("brand_kits").select("kit,status,versao").eq("workspace_id", wsP.id)
        .order("versao", { ascending: false }).limit(8)
        .then((r) => ({ data: ((r.data ?? []).find((k) => k.status === "aprovado") ?? r.data?.[0] ?? null) })),
      admin.from("social_diagnostics").select("conteudo").eq("workspace_id", wsP.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      wsP.lead_id ? admin.from("leads").select("*").eq("id", wsP.lead_id).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    const prev = await runUcfPreview({
      admin, ws: wsP, kit: kitP?.kit ?? null, diag: diagP?.conteudo ?? null,
      lead: leadP ?? null, formato: body.formato,
      prompt: body.prompt, direcao: body.direcao, fixture: body.fixture,
      pinIgUrls: body.ref_urls, refsCfg: body.refs_cfg,
      kitAprovado: kitP?.status === "aprovado",
    });
    // §10 — snapshot persistido: "Gerar com este prompt" reutiliza
    // exatamente este planejamento, sem nova chamada ao planner.
    const snapshotId = `ucf-${Date.now().toString(36)}`;
    const previews = (Array.isArray(await settingGet(admin, "social_ucf_previews"))
      ? await settingGet(admin, "social_ucf_previews") : []) as unknown[];
    await admin.from("app_settings").upsert({
      key: "social_ucf_previews",
      value: [{ id: snapshotId, ts: new Date().toISOString(), wsId: wsP.id,
        fixture: Boolean(body.fixture), snapshot: prev.snapshot },
        ...previews].slice(0, 10),
    }, { onConflict: "key" }).then((r) => {
      if (r.error) console.error("[social-ia] ucf preview persist:", r.error.message);
    });
    return NextResponse.json({
      preview: prev, snapshot_id: snapshotId, estimativa_usd: estimativaP,
      // §7 — transparência: kit de fallback não é identidade aprovada.
      kit_status: kitP?.status ?? null, kit_versao: kitP?.versao ?? null,
      aviso_kit: kitP && kitP.status !== "aprovado"
        ? "Brand Kit em uso NÃO está aprovado — identidade tratada como rascunho." : null,
    }, { headers: { "Cache-Control": "no-store" } });
  }

  // ucf_gerar (§10/§8) — gera imagem com o snapshot EXATO do preview.
  // Escopo de workspace: snapshot de outro cliente nunca é reutilizado.
  // Consumo único: snapshot já utilizado não gera de novo (duplo clique).
  if (body.acao === "ucf_gerar") {
    const previews = (Array.isArray(await settingGet(admin, "social_ucf_previews"))
      ? await settingGet(admin, "social_ucf_previews") : []) as UcfPreviewEntry[];
    const snap = findUcfSnapshot(previews, body.snapshotId, body.workspaceId);
    if (!snap) return NextResponse.json({ error: "Preview não encontrado ou expirado — gere um novo preview." }, { status: 404 });
    if (snap.consumido) {
      return NextResponse.json({
        error: "Este preview já foi utilizado — não geramos duplicatas. Faça um novo preview para gerar outra arte.",
        gerado_url: snap.gerado_url ?? null,
      }, { status: 409 });
    }
    const { data: wsG } = await admin.from("social_workspaces").select("*")
      .eq("id", body.workspaceId).maybeSingle();
    if (!wsG) return NextResponse.json({ error: "Espaço não encontrado." }, { status: 404 });
    const estimativaG = body.modelo ? estCost(body.modelo) : 0.085;
    if (!body.confirmar) {
      return NextResponse.json({ estimativa_usd: estimativaG },
        { headers: { "Cache-Control": "no-store" } });
    }
    const [{ data: kitG }, { data: diagG }, { data: leadG }] = await Promise.all([
      admin.from("brand_kits").select("kit,status,versao").eq("workspace_id", wsG.id)
        .order("versao", { ascending: false }).limit(8)
        .then((r) => ({ data: ((r.data ?? []).find((k) => k.status === "aprovado") ?? r.data?.[0] ?? null) })),
      admin.from("social_diagnostics").select("conteudo").eq("workspace_id", wsG.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      wsG.lead_id ? admin.from("leads").select("*").eq("id", wsG.lead_id).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    try {
      const gen = await runUcfGenerate({
        admin, ws: wsG, kit: kitG?.kit ?? null, diag: diagG?.conteudo ?? null,
        lead: leadG ?? null, snapshot: snap.snapshot, modelo: body.modelo,
        refsOverride: (body.ref_urls?.length || body.refs_cfg)
          ? { pinIgUrls: body.ref_urls, refsCfg: body.refs_cfg } : undefined,
      });
      // Consumo único — marca ANTES de responder: um segundo clique
      // encontra consumido:true e não dispara outra geração paga.
      await admin.from("app_settings").upsert({
        key: "social_ucf_previews",
        value: markUcfSnapshotConsumed(previews, snap.id, snap.wsId, gen.url),
      }, { onConflict: "key" }).then((r) => {
        if (r.error) console.error("[social-ia] ucf gerar consume:", r.error.message);
      });
      return NextResponse.json({ gerado: gen, estimativa_usd: estimativaG },
        { headers: { "Cache-Control": "no-store" } });
    } catch (e) {
      return NextResponse.json({ error: (e as Error).message }, { status: 409 });
    }
  }

  // lab — estimativa obrigatória antes de gastar.
  const estimativa = +body.modelos.reduce((a, m) => a + estCost(m), 0).toFixed(3);
  const maxUsd = Number(await settingGet(admin, "social_lab_max_usd")) || 1.5;
  if (!body.confirmar) {
    return NextResponse.json({
      estimativa_usd: estimativa, limite_usd: maxUsd,
      precisa_confirmar: estimativa > maxUsd,
    }, { headers: { "Cache-Control": "no-store" } });
  }
  if (estimativa > maxUsd) {
    return NextResponse.json({
      error: `Estimativa US$ ${estimativa} acima do limite de US$ ${maxUsd} — ajuste social_lab_max_usd ou rode menos modelos.`,
    }, { status: 402 });
  }

  const { data: ws } = await admin.from("social_workspaces").select("*")
    .eq("id", body.workspaceId).maybeSingle();
  if (!ws) return NextResponse.json({ error: "Espaço não encontrado." }, { status: 404 });
  const [{ data: kitRow }, { data: diagRow }, { data: leadRow }, { data: assets }] = await Promise.all([
    admin.from("brand_kits").select("kit,status,versao").eq("workspace_id", ws.id)
      .order("versao", { ascending: false }).limit(8)
      .then((r) => ({ data: ((r.data ?? []).find((k) => k.status === "aprovado") ?? r.data?.[0] ?? null) })),
    admin.from("social_diagnostics").select("conteudo").eq("workspace_id", ws.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ws.lead_id ? admin.from("leads").select("*").eq("id", ws.lead_id).maybeSingle() : Promise.resolve({ data: null }),
    admin.from("social_assets").select("url,finalidade,permite_ia").eq("workspace_id", ws.id).eq("permite_ia", true).limit(6),
  ]);
  if (body.modo === "benchmark" && !(body.prompt ?? "").trim()) {
    return NextResponse.json({ error: "Benchmark precisa do prompt natural do usuário." }, { status: 400 });
  }
  const lab = await runArtLab({
    admin, ws, kit: kitRow?.kit ?? null, diag: diagRow?.conteudo ?? null,
    lead: leadRow ?? null, formato: body.formato,
    modelos: body.modelos, prompt: body.prompt, direcao: body.direcao,
    refImages: (assets ?? []).map((a: { url: string }) => a.url),
    modo: body.modo, pinIgUrls: body.ref_urls, refsCfg: body.refs_cfg,
    kitAprovado: kitRow?.status === "aprovado",
  });

  // Persiste o run (máx 20) — evidência acessível e comparável.
  const run = {
    ts: new Date().toISOString(), ws: ws.nome, wsId: ws.id, formato: body.formato,
    modo: body.modo,
    copy: lab.copy, briefing: lab.briefing?.conceito ?? null,
    intent_resposta: lab.intent_resposta ?? null,
    intent_modelo: lab.intent_modelo ?? null,
    ucf_resposta: lab.ucf_resposta ?? null,
    ucf_modelo: lab.ucf_modelo ?? null,
    ucf_user: lab.ucf_user ?? null,
    ucf_system: lab.ucf_system ?? null,
    ucf_validacoes: lab.ucf_validacoes ?? [],
    prompt_universal: lab.prompt_universal ?? null,
    refs_enviadas: lab.refs_enviadas ?? [],
    resultados: lab.resultados,
  };
  const runs = (Array.isArray(await settingGet(admin, "social_lab_runs"))
    ? await settingGet(admin, "social_lab_runs") : []) as unknown[];
  // Upsert direto (jsonb) — a RPC configure_app_setting falhava
  // silenciosamente e os runs do lab não eram gravados (§16).
  const { error: runsErr } = await admin.from("app_settings")
    .upsert({ key: "social_lab_runs", value: [run, ...runs].slice(0, 20) },
      { onConflict: "key" });
  if (runsErr) console.error("[social-ia] lab run persist:", runsErr.message);

  return NextResponse.json({ run, estimativa_usd: estimativa }, { headers: { "Cache-Control": "no-store" } });
}
