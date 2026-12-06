import { NextResponse, type NextRequest } from "next/server";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSecret } from "@/lib/social/ai";
import { extractAdaptive, makeVariants, qualityCheck, haloPixels } from "@/lib/social/logo-engine";

// Laboratório de comparação de extração de logos — admin only.
// Compara o motor determinístico local contra provedores especializados
// (BRIA RMBG, remove.bg, BiRefNet via fal.ai) SEM executar nada por conta
// própria: cada provider só dispara quando o admin clica em "Testar".
// Chaves via app_settings/getSecret — nunca expostas ao cliente.

async function requireAdmin() {
  const session = await verifiedSession();
  if (!session) return { error: NextResponse.json({ error: "Entre novamente." }, { status: 401 }) };
  if (!session.profile || session.profile.role !== "admin") {
    return { error: NextResponse.json({ error: "Acesso administrativo necessário." }, { status: 403 }) };
  }
  return { session };
}

// Estimativa de custo por chamada (USD) — mostrada ANTES do admin testar.
const PROVIDERS = [
  {
    id: "engine", nome: "Logo Engine (determinístico)", custoEst: 0,
    env: null as string | null,
    notas: "Local, sharp+buffers — floodfill + topologia + decontaminação por projeção.",
  },
  {
    id: "bria", nome: "BRIA RMBG 2.0", custoEst: 0.04, env: "BRIA_API_KEY",
    notas: "Alpha matting comercial forte. POST engine.prod.bria-api.com/v1/background/remove.",
  },
  {
    id: "removebg", nome: "remove.bg", custoEst: 0.20, env: "REMOVEBG_API_KEY",
    notas: "Referência estabelecida. POST api.remove.bg/v1.0/removebg.",
  },
  {
    id: "birefnet", nome: "BiRefNet (fal.ai)", custoEst: 0.02, env: "FAL_KEY",
    notas: "SOTA open (dichotomous segmentation) via fila serverless fal.ai.",
  },
] as const;

type ProviderId = (typeof PROVIDERS)[number]["id"];

// ── Providers externos — cada um retorna PNG transparente ────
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

async function callBiRefNet(url: string, key: string): Promise<Buffer> {
  const submit = await fetch("https://queue.fal.run/fal-ai/birefnet", {
    method: "POST",
    headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ image_url: url }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!submit.ok) throw new Error(`fal.ai ${submit.status}: ${(await submit.text()).slice(0, 200)}`);
  const q = (await submit.json()) as { status_url?: string; response_url?: string; image?: { url?: string } };
  if (q.image?.url) return Buffer.from(new Uint8Array(await (await fetch(q.image.url)).arrayBuffer()));
  if (!q.response_url) throw new Error("fal.ai: sem response_url");
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    const res = await fetch(q.response_url, {
      headers: { Authorization: `Key ${key}` }, signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) continue;
    const j = (await res.json()) as { image?: { url?: string }; status?: string };
    if (j.image?.url) return Buffer.from(new Uint8Array(await (await fetch(j.image.url)).arrayBuffer()));
    if (j.status === "FAILED" || j.status === "ERROR") throw new Error("BiRefNet: job falhou");
  }
  throw new Error("BiRefNet: timeout aguardando fila");
}

export async function GET() {
  const { session, error } = await requireAdmin();
  if (error) return error;
  const admin = createSupabaseAdminClient();
  const configured: Record<string, boolean> = {};
  for (const p of PROVIDERS) {
    configured[p.id] = p.env ? Boolean(await getSecret(p.env)) : true;
  }
  const { data: logos } = await admin.from("social_assets")
    .select("id,nome,url,workspace_id,created_at")
    .eq("tipo", "logo").order("created_at", { ascending: false }).limit(24);
  return NextResponse.json({
    providers: PROVIDERS.map((p) => ({ ...p, configurado: configured[p.id] })),
    logos: logos ?? [],
  });
}

export async function POST(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const { error } = await requireAdmin();
  if (error) return error;
  const body = (await request.json().catch(() => null)) as
    | { action?: string; provider?: ProviderId; url?: string } | null;
  const url = typeof body?.url === "string" ? body.url : null;
  if (!url || !/^https?:\/\//.test(url)) {
    return NextResponse.json({ error: "url http(s) obrigatória" }, { status: 400 });
  }

  const t0 = Date.now();
  try {
    if (body?.action === "engine") {
      const img = await fetch(url, { signal: AbortSignal.timeout(30_000) })
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`fetch ${r.status}`))));
      const r = await extractAdaptive(Buffer.from(new Uint8Array(img)));
      if (!r) return NextResponse.json({ error: "engine retornou null" }, { status: 422 });
      const v = await makeVariants(r.png);
      const qc = await qualityCheck(r.png);
      const halo = await haloPixels(r.png, r.bg);
      return NextResponse.json({
        tempoMs: Date.now() - t0, custoEst: 0, metodo: r.method,
        alphaCoverage: r.alphaCoverage, haloPx: halo,
        confianca: qc.confiancaLocal, warnings: r.warnings,
        png: `data:image/png;base64,${r.png.toString("base64")}`,
        branca: v.branca.png ? `data:image/png;base64,${v.branca.png.toString("base64")}` : null,
        brancaStatus: v.branca.status,
        preta: v.preta.png ? `data:image/png;base64,${v.preta.png.toString("base64")}` : null,
        pretaStatus: v.preta.status,
      });
    }

    if (body?.action === "provider") {
      const p = PROVIDERS.find((x) => x.id === body.provider);
      if (!p || p.id === "engine" || !p.env) {
        return NextResponse.json({ error: "provider inválido" }, { status: 400 });
      }
      const key = await getSecret(p.env);
      if (!key) {
        return NextResponse.json({ error: `${p.env} não configurada — defina em app_settings antes de testar` }, { status: 400 });
      }
      const fn = p.id === "bria" ? callBria : p.id === "removebg" ? callRemoveBg : callBiRefNet;
      const png = await fn(url, key);
      // mesmas variantes do pipeline real — comparação justa
      const v = await makeVariants(png);
      const qc = await qualityCheck(png);
      return NextResponse.json({
        tempoMs: Date.now() - t0, custoEst: p.custoEst, metodo: p.id,
        confianca: qc.confiancaLocal, warnings: [],
        png: `data:image/png;base64,${png.toString("base64")}`,
        branca: v.branca.png ? `data:image/png;base64,${v.branca.png.toString("base64")}` : null,
        brancaStatus: v.branca.status,
        preta: v.preta.png ? `data:image/png;base64,${v.preta.png.toString("base64")}` : null,
        pretaStatus: v.preta.status,
      });
    }
    return NextResponse.json({ error: "action inválida" }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "falha" }, { status: 502 });
  }
}
