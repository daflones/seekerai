import { NextResponse, type NextRequest } from "next/server";
import { createHash } from "crypto";
import sharp from "sharp";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSecret } from "@/lib/social/ai";
import { genArtImage } from "@/lib/social/artgen";
import { uploadDataUrl } from "@/lib/social/pipeline";
import { extractAdaptive, makeVariants, qualityCheck, haloPixels } from "@/lib/social/logo-engine";

// Laboratório de comparação de extração de logos — admin only.
// Compara o motor determinístico local contra provedores especializados
// (BRIA RMBG, remove.bg, BiRefNet via fal.ai) e contra RESTAURAÇÃO
// GENERATIVA (GPT Image Sunburst / Gemini via OpenRouter, prompt fixo de
// fidelidade — nunca redesenha a marca). NADA dispara sozinho: cada
// método só roda por clique manual do admin. Todo teste gera um registro
// de auditoria em app_settings.logo_lab_runs.

async function requireAdmin() {
  const session = await verifiedSession();
  if (!session) return { error: NextResponse.json({ error: "Entre novamente." }, { status: 401 }) };
  if (!session.profile || session.profile.role !== "admin") {
    return { error: NextResponse.json({ error: "Acesso administrativo necessário." }, { status: 403 }) };
  }
  return { session };
}

// ── Prompt do método generativo (restauração fiel, não redesign) ──
const RESTORE_PROMPT = `Act as a senior brand identity designer and professional logo restoration specialist.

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

// Estimativa de custo por chamada (USD) — mostrada ANTES do admin testar.
// custo real (quando a API devolve usage.cost) sobrepõe a estimativa.
const PROVIDERS = [
  {
    id: "engine", nome: "Logo Engine (determinístico)", custoEst: 0,
    env: null as string | null, tipo: "extracao" as const,
    notas: "Local, sharp+buffers — floodfill + topologia + decontaminação por projeção.",
  },
  {
    id: "bria", nome: "BRIA RMBG 2.0", custoEst: 0.04, env: "BRIA_API_KEY",
    tipo: "extracao" as const,
    notas: "Alpha matting comercial forte. POST engine.prod.bria-api.com/v1/background/remove.",
  },
  {
    id: "removebg", nome: "remove.bg", custoEst: 0.20, env: "REMOVEBG_API_KEY",
    tipo: "extracao" as const,
    notas: "Referência estabelecida. POST api.remove.bg/v1.0/removebg.",
  },
  {
    id: "birefnet", nome: "BiRefNet (fal.ai)", custoEst: 0.01, env: "FAL_KEY",
    tipo: "extracao" as const,
    notas: "SOTA open (dichotomous segmentation) via fila fal.ai — mesma FAL_KEY do BRIA-fal.",
  },
  {
    id: "bria-fal", nome: "BRIA RMBG (via fal.ai)", custoEst: 0.01, env: "FAL_KEY",
    tipo: "extracao" as const,
    notas: "BRIA RMBG hospedada na fal.ai (fal-ai/bria/background/remove) — não precisa de conta BRIA separada.",
  },
  {
    id: "genai-sunburst", nome: "IA generativa · GPT Image Sunburst", custoEst: 0.13,
    env: "OPENROUTER_API_KEY", tipo: "generativo" as const,
    modelo: "openai/gpt-image-2.6-sunburst",
    notas: "Restauração fiel por difusão (não redesenha). Transparência nativa quando suportada; senão pós-processa deterministicamente.",
  },
  {
    id: "genai-gemini", nome: "IA generativa · Gemini 3 Pro Image", custoEst: 0.136,
    env: "OPENROUTER_API_KEY", tipo: "generativo" as const,
    modelo: "google/gemini-3-pro-image",
    notas: "Restauração fiel por difusão. Mesma regra de fidelidade — marca reconstruída fica pendente de revisão, nunca substitui a oficial.",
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

/** true se o PNG tem alpha real (algum pixel translúcido) — decide se a
 * saída generativa precisa de pós-processamento determinístico de fundo. */
async function hasRealAlpha(png: Buffer): Promise<boolean> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 3; i < data.length; i += info.channels * 4) if (data[i] < 250) return true;
  return false;
}

const sha256 = (b: Buffer) => createHash("sha256").update(b).digest("hex").slice(0, 16);
const dataUrl = (b: Buffer) => `data:image/png;base64,${b.toString("base64")}`;

/** Persiste o registro de auditoria do teste (cap 60) — manifesto por
 * execução: método, modelo, prompt, hashes, tempo, custo, métricas. */
async function recordRun(entry: Record<string, unknown>) {
  const admin = createSupabaseAdminClient();
  const { data } = await admin.from("app_settings").select("value").eq("key", "logo_lab_runs").maybeSingle();
  const prev = Array.isArray(data?.value) ? data.value as unknown[] : [];
  const next = [entry, ...prev].slice(0, 60);
  await admin.from("app_settings").upsert({ key: "logo_lab_runs", value: next }, { onConflict: "key" });
}

export async function GET() {
  const { session, error } = await requireAdmin();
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
    logos: logos ?? [],
    runs: Array.isArray(runsRow?.value) ? runsRow.value : [],
  });
}

export async function POST(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const { error } = await requireAdmin();
  if (error) return error;
  const body = (await request.json().catch(() => null)) as
    | { provider?: ProviderId; url?: string } | null;
  const url = typeof body?.url === "string" ? body.url : null;
  if (!url || !/^https?:\/\//.test(url)) {
    return NextResponse.json({ error: "url http(s) obrigatória" }, { status: 400 });
  }
  const p = PROVIDERS.find((x) => x.id === body?.provider);
  if (!p) return NextResponse.json({ error: "provider inválido" }, { status: 400 });
  if (p.env) {
    const key = await getSecret(p.env);
    if (!key) {
      return NextResponse.json({ error: `${p.env} não configurada — defina em app_settings antes de testar` }, { status: 400 });
    }
  }

  const t0 = Date.now();
  const tempo = () => Date.now() - t0;
  const warnings: string[] = [];
  let prompt: string | null = null;
  let modelo: string | null = null;
  let custoReal: number | null = null;
  let transparencyNative = true;

  try {
    const origRes = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!origRes.ok) return NextResponse.json({ error: `fetch ${origRes.status}` }, { status: 502 });
    const orig = Buffer.from(new Uint8Array(await origRes.arrayBuffer()));

    let png: Buffer; // PNG transparente final (master das variantes)
    let metodo: string = p.id;
    let engineMeta: Record<string, unknown> = {};

    if (p.tipo === "generativo") {
      prompt = RESTORE_PROMPT;
      const diag: string[] = [];
      const gen = await genArtImage(RESTORE_PROMPT, [url], "premium", {
        candidates: [(p as { modelo: string }).modelo], quality: "high",
      }, diag);
      if (!gen) {
        return NextResponse.json({ error: `modelo não respondeu — ${diag.join(" | ") || "sem imagem"}` }, { status: 502 });
      }
      modelo = gen.modelo;
      custoReal = gen.costUsd;
      const out = gen.url.startsWith("data:")
        ? Buffer.from(gen.url.slice(gen.url.indexOf(",") + 1), "base64")
        : Buffer.from(new Uint8Array(await (await fetch(gen.url)).arrayBuffer()));
      // transparência nativa? se não, pós-processa deterministicamente
      // (fundo uniforme → floodfill+decontaminação) — registrado no manifesto.
      if (await hasRealAlpha(out)) {
        png = out;
      } else {
        transparencyNative = false;
        const r2 = await extractAdaptive(out);
        if (!r2 || r2.method === "sem_extracao") {
          warnings.push("saída generativa sem alpha e fundo não removível deterministicamente — PNG opaco entregue");
          png = out;
        } else {
          png = r2.png;
          warnings.push(...r2.warnings);
          warnings.push("transparência pós-processada pelo motor determinístico (modelo não gerou alpha nativo)");
        }
      }
      metodo = `${p.id}+${transparencyNative ? "alpha_nativo" : "pos_deterministico"}`;
    } else if (p.id === "engine") {
      const r = await extractAdaptive(orig);
      if (!r) return NextResponse.json({ error: "engine retornou null" }, { status: 422 });
      png = r.png;
      warnings.push(...r.warnings);
      engineMeta = { metodoEngine: r.method, alphaCoverage: r.alphaCoverage, bg: r.bg };
    } else {
      const key = (await getSecret(p.env!))!;
      const fn = p.id === "bria" ? callBria : p.id === "removebg" ? callRemoveBg
        : (u: string, k: string) => callFal(u, k, FAL_MODELS[p.id] ?? p.id);
      png = await fn(url, key);
    }

    // variantes derivadas do MESMO master — geometria idêntica (regra §6)
    const v = await makeVariants(png);
    const qc = await qualityCheck(png);
    const halo = await haloPixels(png, engineMeta.bg as number[] | undefined ?? [255, 255, 255]);
    if (halo > 40) warnings.push(`halo: ${halo}px claros opacos na borda`);

    // upload dos PNGs reais pro storage (download persistente + manifesto)
    const admin = createSupabaseAdminClient();
    const tag = `${Date.now()}-${p.id}`;
    const [uT, uB, uP] = await Promise.all([
      uploadDataUrl(admin, dataUrl(png), `logo-lab/${tag}-transparente.png`),
      v.branca.png ? uploadDataUrl(admin, dataUrl(v.branca.png), `logo-lab/${tag}-branca.png`) : Promise.resolve(null),
      v.preta.png ? uploadDataUrl(admin, dataUrl(v.preta.png), `logo-lab/${tag}-preta.png`) : Promise.resolve(null),
    ]);

    const run = {
      ts: new Date().toISOString(),
      metodo: p.id, tipo: p.tipo, modelo, prompt,
      hashOriginal: sha256(orig), hashResultado: sha256(png),
      tempoMs: tempo(), custoEstimado: p.custoEst, custoReal,
      status: p.tipo === "generativo" ? "reconstruida_pendente" : "pendente_revisao",
      haloPx: halo, warnings,
      transparenciaNativa: transparencyNative,
      variantesMesmoMaster: true,
      confianca: qc.confiancaLocal,
      fonte: url.slice(0, 200),
      arquivos: { transparente: uT, branca: uB, preta: uP },
    };
    await recordRun(run).catch(() => {}); // auditoria não bloqueia a resposta

    return NextResponse.json({
      ...run,
      png: uT ?? dataUrl(png),
      branca: uB ?? (v.branca.png ? dataUrl(v.branca.png) : null),
      brancaStatus: v.branca.status,
      preta: uP ?? (v.preta.png ? dataUrl(v.preta.png) : null),
      pretaStatus: v.preta.status,
      alphaCoverage: engineMeta.alphaCoverage,
      metodoEngine: engineMeta.metodoEngine,
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "falha" }, { status: 502 });
  }
}
