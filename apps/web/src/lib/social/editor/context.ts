import "server-only";

// Contexto de marca compartilhado pelo analyzer e pelo copiloto:
// fontes aprovadas do Brand Kit + paleta (kit e spec) + copy planejada
// pelo UCF + catálogo de fontes renderizáveis. É "pista, não verdade"
// — a imagem continua mandando (§18, fontstyle_reconstruct).
import type { SupabaseClient } from "@supabase/supabase-js";
import { ART_FONTS } from "../fonts";
import type { ArtSpec } from "../layers";
import type { BrandCtx } from "./prompts";

const s = (v: unknown, max = 60) =>
  typeof v === "string" ? v.trim().slice(0, max) || undefined : undefined;

export async function loadBrandCtx(
  admin: SupabaseClient,
  post: { workspace_id?: unknown; spec?: unknown },
  meta?: Record<string, unknown> | null,
): Promise<BrandCtx> {
  const ctx: BrandCtx = { artFonts: [...ART_FONTS] };

  if (post.workspace_id) {
    const { data: kits } = await admin.from("brand_kits")
      .select("kit,versao,status").eq("workspace_id", post.workspace_id)
      .order("versao", { ascending: false }).limit(8);
    const kit = ((kits ?? []).find((k) => k.status === "aprovado") ?? kits?.[0])
      ?.kit as Record<string, unknown> | undefined;
    if (kit) {
      const f = kit.fontes as Record<string, unknown> | undefined;
      ctx.fontes = [f?.titulo, f?.texto, f?.apoio, f?.destaque]
        .map((v) => s(v)).filter(Boolean) as string[];
      const cores = kit.cores as Record<string, unknown> | undefined;
      const nomes = cores?.nomes as Record<string, unknown> | undefined;
      const paleta = Array.isArray(cores?.paleta) ? cores.paleta as unknown[] : [];
      ctx.paleta = {};
      paleta.slice(0, 8).forEach((hex, i) => {
        const nome = nomes ? s(nomes[String(i)]) ?? s(nomes[String(hex)]) : undefined;
        const hx = s(hex, 16);
        if (hx?.startsWith("#")) ctx.paleta![nome ?? `cor${i + 1}`] = hx;
      });
      if (!Object.keys(ctx.paleta).length) delete ctx.paleta;
      if (!ctx.fontes.length) delete ctx.fontes;
    }
  }

  // Copy planejada: UCF + camadas de texto do spec atual.
  const plan = meta?.ucf_parsed as Record<string, unknown> | undefined;
  const creative = plan?.creative as Record<string, unknown> | undefined;
  const ucf = (Array.isArray(creative?.textos_da_arte) ? creative?.textos_da_arte
    : Array.isArray(plan?.textos_da_arte) ? plan?.textos_da_arte : []) as unknown[];
  const specTexts = ((post.spec as ArtSpec | null)?.slides ?? [])
    .flatMap((sl) => sl.layers).filter((l) => l.type === "text" && l.text)
    .map((l) => l.text!) as string[];
  ctx.textosPlanejados = [...ucf, ...specTexts]
    .map((t) => s(t, 120)).filter(Boolean) as string[];
  ctx.textosPlanejados = [...new Set(ctx.textosPlanejados)].slice(0, 10);
  if (!ctx.textosPlanejados.length) delete ctx.textosPlanejados;
  return ctx;
}
