import { NextResponse, type NextRequest } from "next/server";
import { createHash } from "crypto";
import sharp from "sharp";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSecret } from "@/lib/social/ai";
import { genArtImage } from "@/lib/social/artgen";
import { uploadDataUrl } from "@/lib/social/pipeline";
import { extractAdaptive, makeVariants, qualityCheck, haloPixels, refineAlpha } from "@/lib/social/logo-engine";
import { DEFAULT_LAB_BUDGET_USD, estimateRunCost, budgetExceeded } from "@/lib/social/logo-lab-budget";

// Laboratório de comparação de extração/restauração de logos — admin only.
// V3: foco em GPT Image Sunburst + Gemini 3 Pro Image (já configurados via
// OpenRouter) com o Logo Engine determinístico como auxiliar ADAPTATIVO —
// nunca como segunda extração cega sobre saída já boa (§7). BRIA/BiRefNet/
// remove.bg ficam preservados como extensão futura — sem novas credenciais.
// NADA dispara sozinho: cada método só roda por clique manual do admin e
// a estimativa é validada contra o orçamento ANTES da chamada paga (§9).
// Todo teste persiste a imagem bruta + estágios + manifesto de auditoria
// em app_settings.logo_lab_runs (§12).

async function requireAdmin() {
  const session = await verifiedSession();
  if (!session) return { error: NextResponse.json({ error: "Entre novamente." }, { status: 401 }) };
  if (!session.profile || session.profile.role !== "admin") {
    return { error: NextResponse.json({ error: "Acesso administrativo necessário." }, { status: 403 }) };
  }
  return { session };
}

// ── Presets de prompt do método generativo (§5) ──
const PROMPT_LEGACY = `Act as a senior brand identity designer and professional logo restoration specialist.

Use the attached image as the sole visual reference.

Recover and isolate the exact original logo, preserving its complete visual identity.

This is a faithful logo restoration task, NOT a redesign.

STRICT REQUIREMENTS:
- Preserve the exact geometry, shapes, proportions and alignment.
- Preserve all typography, letterforms, spacing and symbols.
- Preserve the original colors.
- Preserve all intentional negative spaces.
- Do not add, remove, reinterpret or modernize any element.
- Remove only the unwanted background.
- Use a genuinely transparent background with an alpha channel whenever supported.
- Reproduce clean, precise, naturally antialiased contours.
- Eliminate white fringes, halos, background contamination and jagged edges.
- Preserve fine details and original stroke thickness.
- Do not introduce shadows, outlines, textures, gradients or lighting effects that are not present in the original logo.
Produce a single isolated logo, centered with generous transparent margins, suitable for professional branding applications.

The result must match the supplied logo as closely as possible, with the clean appearance of a professionally prepared vector asset.

No mockup. No presentation board. No additional text. No visible background.`;

const PROMPT_FAITHFUL_V1 = `Act as a senior brand identity designer, expert logo restoration specialist and professional digital imaging technician.

Use the supplied reference image as the sole source of visual identity.

Your task is to faithfully isolate, recover and restore the existing logo, producing a clean professional branding asset.

This is a precise logo extraction and restoration task, NOT a logo design, redesign or creative reinterpretation task.

First, carefully analyze the original reference and visually identify the complete identity of the brand.

Identify its:

- Outer silhouette.
- Geometry.
- Symbols.
- Typography.
- Letterforms.
- Alignment.
- Proportions.
- Spacing.
- Decorative ornaments.
- Original colors.
- Intentional internal backgrounds.
- Borders.
- Filled areas.
- Negative spaces.
- Fine details.

Distinguish the unwanted external image background from all intentional internal components of the logo.

## CRITICAL FIDELITY REQUIREMENTS

Preserve the exact original identity wherever the reference provides sufficient visual information.

- Preserve the original geometry and silhouette.
- Preserve every symbol, illustration and decorative detail.
- Preserve every letter, including its exact spelling, shape, weight and spacing.
- Preserve the original typography without substituting another typeface.
- Preserve the original proportions and alignment.
- Preserve the original colors and their visual relationships.
- Preserve intentional internal backgrounds and colored fills.
- Preserve intentional negative spaces and openings.
- Preserve original stroke thickness.
- Preserve the relationship between all visual components.
- Preserve legitimate borders and outlines.
- Never create new transparent holes within solid parts of the logo.
- Never erase parts of letters, symbols or ornaments.
- Never invent missing symbols or lettering.
- Never modernize, simplify, stylize, embellish or redesign the brand.

When the source does not provide sufficient information to recover a detail accurately, do not invent a replacement.

## BACKGROUND ISOLATION

Remove exclusively the unwanted background surrounding the complete logo.

An internal colored field, emblem background, shield, badge, plate or enclosed fill may be an essential component of the original identity.

Preserve these intentional internal components.

Do not remove an internal color merely because it matches the external background.

Do not confuse intentional white outlines with unwanted white fringes.

Do not confuse legitimate dark outlines with background contamination.

Preserve all intentional color separation between the logo's visual components.

If the logo appears inside a photograph or social media publication, isolate only the actual brand identity and exclude unrelated photographs, promotional messages, addresses, phone numbers and decorative elements that do not belong to the logo.

## PROFESSIONAL EDGE QUALITY

Produce exceptionally clean, precise and naturally antialiased contours.

The edges must have the quality of a professionally prepared branding asset.

- No unwanted white fringes.
- No dark halos.
- No colored background contamination.
- No jagged edges.
- No unwanted outlines.
- No residual background pixels.
- No unnecessary blur.
- No artificial sharpness.
- No damaged typography.
- No missing ornaments.
- No unintended transparency inside solid elements.
- No distorted geometry.

Preserve fine details and smooth curves without reducing the original stroke thickness.

Remove compression artifacts only when doing so does not alter the original identity.

## COLOR AND MATERIAL

Maintain the original colors.

Do not introduce gradients, highlights, shadows, textures, metallic effects or lighting that were not present in the reference.

The result should be a clean digital logo asset, not a photographed object.

## OUTPUT REQUIREMENTS

Produce ONE isolated logo in its original colors.

Center the logo with a small, even transparent safety margin.

Preserve its original aspect ratio.

Do not stretch, rotate or rearrange the composition.

Use genuine transparent alpha when the model supports it.

Do not simulate transparency with a checkerboard pattern.

If genuine transparency is unavailable, use the exact uniform background color supplied separately in the technical output instructions.

That background color must appear exclusively outside the logo.

Do not generate white and black variants in the same image.

No mockup.

No presentation board.

No additional text.

No unnecessary effects.

No redesign.

The final result must match the supplied brand identity as faithfully as possible and have the clean appearance of a professionally prepared logo asset suitable for websites, social media, print and branding applications.`;

const PRESETS = [
  { id: "faithful-v1", nome: "Faithful Logo Restoration V1", prompt: PROMPT_FAITHFUL_V1 },
  { id: "restauracao-v0", nome: "Prompt generativo anterior (v0)", prompt: PROMPT_LEGACY },
  { id: "custom", nome: "Personalizado (admin)", prompt: null },
] as const;

type PresetId = (typeof PRESETS)[number]["id"];

// Estimativa de custo por chamada (USD) — mostrada ANTES do admin testar.
// custo real (quando a API devolve usage.cost) sobrepõe a estimativa.
const PROVIDERS = [
  {
    id: "engine", nome: "Logo Engine (determinístico)", custoEst: 0,
    env: null as string | null, tipo: "extracao" as const,
    notas: "Local, sharp+buffers — floodfill + topologia + decontaminação por projeção.",
  },
  {
    id: "genai-sunburst", nome: "IA generativa · GPT Image Sunburst", custoEst: 0.11,
    env: "OPENROUTER_API_KEY", tipo: "generativo" as const,
    modelo: "openai/gpt-image-2.6-sunburst",
    notas: "Restauração fiel por difusão (não redesenha). Transparência nativa quando suportada; senão pós-processa deterministicamente.",
  },
  {
    id: "genai-gemini", nome: "IA generativa · Gemini 3 Pro Image", custoEst: 0.14,
    env: "OPENROUTER_API_KEY", tipo: "generativo" as const,
    modelo: "google/gemini-3-pro-image",
    notas: "Restauração fiel por difusão. Sem alpha nativo confiável → fundo sólido controlado + remoção determinística externa.",
  },
  // Extensões futuras — preservadas no código, desabilitadas sem credencial
  // (§10.1: não necessárias nesta etapa, nenhuma chamada é feita sem clique).
  {
    id: "bria", nome: "BRIA RMBG 2.0 (direta)", custoEst: 0.04, env: "BRIA_API_KEY",
    tipo: "extracao" as const, futuro: true,
    notas: "Extensão futura. POST engine.prod.bria-api.com/v1/background/remove.",
  },
  {
    id: "bria-fal", nome: "BRIA RMBG (via fal.ai)", custoEst: 0.01, env: "FAL_KEY",
    tipo: "extracao" as const, futuro: true,
    notas: "Extensão futura — fal-ai/bria/background/remove.",
  },
  {
    id: "birefnet", nome: "BiRefNet (fal.ai)", custoEst: 0.01, env: "FAL_KEY",
    tipo: "extracao" as const, futuro: true,
    notas: "Extensão futura — fila fal-ai/birefnet.",
  },
  {
    id: "removebg", nome: "remove.bg", custoEst: 0.20, env: "REMOVEBG_API_KEY",
    tipo: "extracao" as const, futuro: true,
    notas: "Extensão futura — api.remove.bg/v1.0/removebg.",
  },
] as const;

type ProviderId = (typeof PROVIDERS)[number]["id"];

// ── Providers de segmentação — cada um retorna PNG transparente ──
async function callBria(url: string, key: string): Promise<Buffer> {
  const img = await (await fetch(url)).arrayBuffer();
  const fd = new FormData();
  fd.append("file", new Blob([img]), "logo.png");
  const res = await fetch("https://engine.prod.bria-api.com/v1/background/remove", {
    method: "POST", headers: { api_token: key }, body: fd,
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`BRIA ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const ct = res.headers.get("content-type") ?? "";
  if (ct.includes("image")) return Buffer.from(new Uint8Array(await res.arrayBuffer()));
  const j = (await res.json()) as { result_url?: string; image_url?: string };
  const out = j.result_url ?? j.image_url;
  if (!out) throw new Error("BRIA: resposta sem imagem");
  return Buffer.from(new Uint8Array(await (await fetch(out)).arrayBuffer()));
}

async function callRemoveBg(url: string, key: string): Promise<Buffer> {
  const fd = new FormData();
  fd.append("image_url", url);
  fd.append("size", "auto");
  const res = await fetch("https://api.remove.bg/v1.0/removebg", {
    method: "POST", headers: { "X-Api-Key": key }, body: fd,
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`remove.bg ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return Buffer.from(new Uint8Array(await res.arrayBuffer()));
}

/** Fila fal.ai genérica — modelos image_url→image.url (BiRefNet, BRIA…).
 * Uma FAL_KEY cobre todos os modelos fal: birefnet, bria/background/remove… */
async function callFal(url: string, key: string, model: string): Promise<Buffer> {
  const submit = await fetch(`https://queue.fal.run/${model}`, {
    method: "POST",
    headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ image_url: url }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!submit.ok) throw new Error(`fal.ai ${submit.status}: ${(await submit.text()).slice(0, 200)}`);
  const q = (await submit.json()) as { status_url?: string; response_url?: string; image?: { url?: string } };
  if (q.image?.url) return Buffer.from(new Uint8Array(await (await fetch(q.image.url)).arrayBuffer()));
  if (!q.response_url) throw new Error(`fal.ai (${model}): sem response_url`);
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    const res = await fetch(q.response_url, {
      headers: { Authorization: `Key ${key}` }, signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) continue;
    const j = (await res.json()) as { image?: { url?: string }; status?: string };
    if (j.image?.url) return Buffer.from(new Uint8Array(await (await fetch(j.image.url)).arrayBuffer()));
    if (j.status === "FAILED" || j.status === "ERROR") throw new Error(`${model}: job falhou`);
  }
  throw new Error(`${model}: timeout aguardando fila`);
}

const FAL_MODELS: Record<string, string> = {
  birefnet: "fal-ai/birefnet",
  "bria-fal": "fal-ai/bria/background/remove",
};

const sha256 = (b: Buffer) => createHash("sha256").update(b).digest("hex").slice(0, 16);
const dataUrl = (b: Buffer) => `data:image/png;base64,${b.toString("base64")}`;
const hexToRgb = (h: string): number[] | null => {
  const m = /^#?([0-9a-f]{6})$/i.exec(h.trim());
  return m ? [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)] : null;
};

/** Persiste o registro de auditoria do teste (cap 60) — manifesto por
 * execução: método, modelo, preset, prompt, hashes, estágios, custos. */
async function recordRun(entry: Record<string, unknown>) {
  const admin = createSupabaseAdminClient();
  const { data } = await admin.from("app_settings").select("value").eq("key", "logo_lab_runs").maybeSingle();
  const prev = Array.isArray(data?.value) ? data.value as unknown[] : [];
  const next = [entry, ...prev].slice(0, 60);
  await admin.from("app_settings").upsert({ key: "logo_lab_runs", value: next }, { onConflict: "key" });
}

async function labBudget(): Promise<number> {
  const admin = createSupabaseAdminClient();
  const { data } = await admin.from("app_settings").select("value").eq("key", "logo_lab_budget_usd").maybeSingle();
  const v = typeof data?.value === "number" ? data.value : parseFloat(String(data?.value ?? ""));
  return Number.isFinite(v) && v > 0 ? v : DEFAULT_LAB_BUDGET_USD;
}

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;
  const admin = createSupabaseAdminClient();
  const configured: Record<string, boolean> = {};
  for (const p of PROVIDERS) {
    configured[p.id] = p.env ? Boolean(await getSecret(p.env)) : true;
  }
  const [{ data: logos }, { data: runsRow }] = await Promise.all([
    admin.from("social_assets")
      .select("id,nome,url,workspace_id,created_at")
      .eq("tipo", "logo").order("created_at", { ascending: false }).limit(24),
    admin.from("app_settings").select("value").eq("key", "logo_lab_runs").maybeSingle(),
  ]);
  return NextResponse.json({
    providers: PROVIDERS.map((p) => ({ ...p, configurado: configured[p.id] })),
    presets: PRESETS.map((p) => ({ id: p.id, nome: p.nome })),
    orcamentoUsd: await labBudget(),
    logos: logos ?? [],
    runs: Array.isArray(runsRow?.value) ? runsRow.value : [],
  });
}

type PostOpts = {
  quality?: "low" | "medium" | "high";
  nativoAlpha?: boolean;         // GPT: pede background:"transparent" à API
  bgColor?: string;              // fundo sólido controlado (hex) p/ modelos sem alpha
  postProcess?: "auto" | "none" | "full";
  genVariantes?: boolean;
};

export async function POST(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const { error } = await requireAdmin();
  if (error) return error;
  const body = (await request.json().catch(() => null)) as
    | { provider?: ProviderId; url?: string; preset?: PresetId; customPrompt?: string; opts?: PostOpts } | null;
  const url = typeof body?.url === "string" ? body.url : null;
  if (!url || !/^https?:\/\//.test(url)) {
    return NextResponse.json({ error: "url http(s) obrigatória" }, { status: 400 });
  }
  const p = PROVIDERS.find((x) => x.id === body?.provider);
  if (!p) return NextResponse.json({ error: "provider inválido" }, { status: 400 });
  const opts: PostOpts = body?.opts ?? {};
  const quality = opts.quality ?? "high";
  const orcamento = await labBudget();
  const custoEstimado = estimateRunCost(p.custoEst, p.tipo === "generativo" ? quality : null);

  // §9 — bloqueio prévio: se a estimativa máxima calculável já estoura o
  // orçamento, a chamada paga NÃO é feita (sem retries/refinos pagos).
  if (budgetExceeded(custoEstimado, orcamento)) {
    return NextResponse.json({
      error: `Estimativa US$ ${custoEstimado.toFixed(3)} acima do orçamento US$ ${orcamento.toFixed(2)} — ajuste a qualidade ou o limite (app_settings.logo_lab_budget_usd)`,
      custoEstimado, orcamento,
    }, { status: 402 });
  }
  if (p.env) {
    const key = await getSecret(p.env);
    if (!key) {
      return NextResponse.json({ error: `${p.env} não configurada — cadastre em Admin → Integrações` }, { status: 400 });
    }
  }

  const t0 = Date.now();
  const tempo = () => Date.now() - t0;
  const warnings: string[] = [];
  const posOps: string[] = [];
  let prompt: string | null = null;
  let presetUsado: string | null = null;
  let modelo: string | null = null;
  let custoReal: number | null = null;
  let transparencyNative = false;
  let bgCorUsada: string | null = null;

  try {
    const origRes = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!origRes.ok) return NextResponse.json({ error: `fetch ${origRes.status}` }, { status: 502 });
    const orig = Buffer.from(new Uint8Array(await origRes.arrayBuffer()));

    let png: Buffer;               // master transparente final
    let metodo: string = p.id;
    let engineMeta: Record<string, unknown> = {};
    let bruta: Buffer | null = null;      // saída crua do modelo (forense §3)
    let antesContorno: Buffer | null = null; // estágio intermediário (§10.4)

    if (p.tipo === "generativo") {
      // Preset de prompt + instruções técnicas por capacidade real do modelo
      const preset = PRESETS.find((x) => x.id === (body?.preset ?? "faithful-v1")) ?? PRESETS[0];
      presetUsado = preset.id;
      const basePrompt = preset.id === "custom"
        ? (typeof body?.customPrompt === "string" && body.customPrompt.trim() ? body.customPrompt.trim() : PROMPT_FAITHFUL_V1)
        : preset.prompt!;
      const isGpt = /^openai\//.test((p as { modelo?: string }).modelo ?? "");
      const tech: string[] = [];
      if (isGpt && opts.nativoAlpha !== false) {
        tech.push("TECHNICAL OUTPUT INSTRUCTIONS: Produce a PNG with a genuine transparent alpha channel. Every pixel outside the logo must be fully transparent (alpha = 0).");
      } else {
        const bg = hexToRgb(opts.bgColor ?? "#2ee6a8") ?? [46, 230, 168];
        bgCorUsada = "#" + bg.map((v) => v.toString(16).padStart(2, "0")).join("");
        tech.push(`TECHNICAL OUTPUT INSTRUCTIONS: Genuine transparency is unavailable. Place the isolated logo on a flat, uniform, solid background of exactly ${bgCorUsada} covering the entire canvas outside the logo. The background must be one single flat color — no gradients, no shadows, no vignettes, no textures. That color must appear exclusively outside the logo.`);
      }
      prompt = `${basePrompt}\n\n${tech.join("\n")}`;

      const diag: string[] = [];
      const gen = await genArtImage(prompt, [url], "premium", {
        candidates: [(p as { modelo: string }).modelo], quality,
        background: isGpt && opts.nativoAlpha !== false ? "transparent" : undefined,
      }, diag);
      if (!gen) {
        return NextResponse.json({ error: `modelo não respondeu — ${diag.join(" | ") || "sem imagem"}` }, { status: 502 });
      }
      modelo = gen.modelo;
      custoReal = gen.costUsd;
      bruta = gen.url.startsWith("data:")
        ? Buffer.from(gen.url.slice(gen.url.indexOf(",") + 1), "base64")
        : Buffer.from(new Uint8Array(await (await fetch(gen.url)).arrayBuffer()));

      // §7 — pós-processamento ADAPTATIVO, nunca segunda extração cega:
      //   auto  → refineAlpha decide por evidência (alpha real + limpo = não toca)
      //   none  → bruta vira master sem qualquer alteração
      //   full  → extractAdaptive completo (útil p/ fundo sólido controlado)
      const mode = opts.postProcess ?? "auto";
      if (mode === "none") {
        png = bruta;
        posOps.push("nenhum — modo 'sem pós-processamento'");
        transparencyNative = true;
      } else if (mode === "full") {
        const r = await extractAdaptive(bruta);
        if (!r || r.method === "sem_extracao") {
          png = bruta;
          warnings.push("pós-processamento completo falhou — bruta entregue");
        } else {
          png = r.png;
          posOps.push(`extractAdaptive:${r.method}`);
          warnings.push(...r.warnings);
        }
        transparencyNative = false;
      } else {
        const r = await refineAlpha(bruta);
        png = r.png;
        posOps.push(...r.ops);
        transparencyNative = r.metodo === "alpha_nativo" || r.metodo === "falhou";
        if (!transparencyNative) warnings.push("transparência pós-processada pelo motor determinístico (modelo não gerou alpha nativo)");
        if (r.metodo === "falhou") warnings.push("saída generativa sem alpha e fundo não removível — PNG opaco entregue");
        if (r.haloBefore > 40) warnings.push(`halo residual na saída do modelo: ${r.haloBefore}px → ${r.haloAfter}px após decontaminação`);
        antesContorno = r.antesContorno ?? null;
      }
      metodo = `${p.id}+${transparencyNative ? "alpha_nativo" : "pos_deterministico"}`;
    } else if (p.id === "engine") {
      const r = await extractAdaptive(orig);
      if (!r) return NextResponse.json({ error: "engine retornou null" }, { status: 422 });
      png = r.png;
      warnings.push(...r.warnings);
      engineMeta = { metodoEngine: r.method, alphaCoverage: r.alphaCoverage, bg: r.bg };
      transparencyNative = r.method === "alpha_nativo";
    } else {
      const key = (await getSecret(p.env!))!;
      const fn = p.id === "bria" ? callBria : p.id === "removebg" ? callRemoveBg
        : (u: string, k: string) => callFal(u, k, FAL_MODELS[p.id] ?? p.id);
      png = await fn(url, key);
    }

    // §8 — variantes derivadas do MESMO master (geometria idêntica, custo 0)
    // ou marcadas como não geradas/incompatíveis — nunca forçadas.
    const gerarVariantes = opts.genVariantes !== false;
    const v = gerarVariantes ? await makeVariants(png) : null;
    const qc = await qualityCheck(png);
    const halo = await haloPixels(png, engineMeta.bg as number[] | undefined ?? [255, 255, 255]);
    if (halo > 40) warnings.push(`halo: ${halo}px claros opacos na borda`);
    const meta = await sharp(png).metadata();

    // Upload dos PNGs reais — bruta + estágios + master + variantes (§3/§10.4)
    const admin = createSupabaseAdminClient();
    const tag = `${Date.now()}-${p.id}`;
    const [uR, uC, uT, uB, uP] = await Promise.all([
      bruta ? uploadDataUrl(admin, dataUrl(bruta), `logo-lab/${tag}-bruta.png`) : Promise.resolve(null),
      antesContorno ? uploadDataUrl(admin, dataUrl(antesContorno), `logo-lab/${tag}-antes-contorno.png`) : Promise.resolve(null),
      uploadDataUrl(admin, dataUrl(png), `logo-lab/${tag}-master.png`),
      v?.branca.png ? uploadDataUrl(admin, dataUrl(v.branca.png), `logo-lab/${tag}-branca.png`) : Promise.resolve(null),
      v?.preta.png ? uploadDataUrl(admin, dataUrl(v.preta.png), `logo-lab/${tag}-preta.png`) : Promise.resolve(null),
    ]);

    const run = {
      id: tag,
      ts: new Date().toISOString(),
      metodo, tipo: p.tipo, modelo,
      preset: presetUsado, prompt,
      hashOriginal: sha256(orig), hashBruta: bruta ? sha256(bruta) : null, hashMaster: sha256(png),
      dimensoes: { w: meta.width, h: meta.height }, quality,
      tempoMs: tempo(), custoEstimado, custoReal,
      status: p.tipo === "generativo" ? "reconstruida_pendente" : "pendente_revisao",
      haloPx: halo, warnings,
      transparenciaNativa: transparencyNative,
      corFundoControlada: bgCorUsada,
      posProcessamento: posOps,
      statusVariantes: {
        branca: !gerarVariantes ? "nao_gerada" : v!.branca.status,
        preta: !gerarVariantes ? "nao_gerada" : v!.preta.status,
      },
      variantesMesmoMaster: true,
      confianca: qc.confiancaLocal,
      fonte: url.slice(0, 200),
      arquivos: { bruta: uR, antesContorno: uC, master: uT, branca: uB, preta: uP },
      aprovacao: "pendente",
    };
    await recordRun(run).catch(() => {}); // auditoria não bloqueia a resposta

    return NextResponse.json({
      ...run,
      png: uT ?? dataUrl(png),
      bruta: uR ?? (bruta ? dataUrl(bruta) : null),
      antesContorno: uC ?? (antesContorno ? dataUrl(antesContorno) : null),
      branca: uB ?? (v?.branca.png ? dataUrl(v.branca.png) : null),
      preta: uP ?? (v?.preta.png ? dataUrl(v.preta.png) : null),
      alphaCoverage: engineMeta.alphaCoverage,
      metodoEngine: engineMeta.metodoEngine,
      orcamento,
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "falha" }, { status: 502 });
  }
}
