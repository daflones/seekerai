import "server-only";

// Espécimes tipográficos programáticos (§8) — Satori renderiza amostras
// com as fontes REAIS do Brand Kit aprovado. Uso exclusivo: referência
// visual da identidade tipográfica para o modelo de imagem (quando o
// provedor aceita referências) e diagnóstico. NUNCA é motor de arte —
// não compõe a peça, só mostra "cara" das letras aprovadas.
//
// Grátis: fontes do Google Fonts (mesmo fetcher cacheado do pipeline),
// render local, cache em memória + bucket por hash da configuração.

import { ImageResponse } from "next/og";
import { loadArtFonts } from "./fonts";
import { fontSpec } from "./typography-catalog";

export interface TypoSpecimenOpts {
  bg?: string; fg?: string; accent?: string;
  titulo?: string; texto?: string;
  pesoTitulo?: number; pesoTexto?: number;
  headline?: string; apoio?: string;
}

const num = (v: unknown, fb: number): number => {
  const n = parseInt(String(v ?? ""), 10);
  return [400, 500, 600, 700, 800, 900].includes(n) ? n : fb;
};

const hex = (v: unknown, fb: string): string =>
  typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : fb;

/** Digest do kit → parâmetros do espécime (famílias + pesos reais da
 *  proposta vigente; cai para titulo/texto legados sem propostas). */
export function specimenParams(fontes: Record<string, unknown> | null | undefined): TypoSpecimenOpts | null {
  if (!fontes || typeof fontes !== "object") return null;
  const props = Array.isArray(fontes.propostas)
    ? fontes.propostas.filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
    : [];
  const sel = Number(fontes.selecionada), rec = Number(fontes.recomendada);
  const idx = Number.isInteger(sel) && sel >= 0 && sel < props.length ? sel
    : Number.isInteger(rec) && rec >= 0 && rec < props.length ? rec : 0;
  const p = props[idx] ?? {};
  const titulo = String(p.titulo ?? fontes.titulo ?? "").trim();
  if (!titulo || !fontSpec(titulo)) return null;
  const texto = String(p.texto ?? fontes.texto ?? titulo).trim() || titulo;
  const pesos = (p.pesos ?? fontes.pesos ?? {}) as Record<string, unknown>;
  const low = (s: unknown) => parseInt(String(s ?? "").split(/[-–]/)[0], 10);
  return {
    titulo, texto: fontSpec(texto) ? texto : titulo,
    pesoTitulo: num(low(pesos.titulo), num(fontSpec(titulo)?.pesos_editor[0], 400)),
    pesoTexto: num(low(pesos.texto), 400),
  };
}

const memCache = new Map<string, Promise<Buffer | null>>();

/** Renderiza o espécime (PNG ~960×560): título + linha de apoio +
 *  microtipografia + alfabeto acentuado + números — o mínimo para um
 *  modelo de imagem "ver" a identidade, sem copiar textos nem layout. */
export async function renderTypoSpecimen(
  fontes: Record<string, unknown> | null | undefined,
  colors: { bg?: string; fg?: string; accent?: string } = {},
): Promise<{ png: Buffer; params: TypoSpecimenOpts } | null> {
  const prm = specimenParams(fontes);
  if (!prm) return null;
  const bg = hex(colors.bg, "#171226"), fg = hex(colors.fg, "#f6f1ff"), accent = hex(colors.accent, "#ffc36b");
  const key = `${prm.titulo}|${prm.texto}|${prm.pesoTitulo}|${prm.pesoTexto}|${bg}|${fg}|${accent}`;
  let p = memCache.get(key);
  if (!p) {
    p = (async () => {
      const fonts = await loadArtFonts([prm.titulo!, prm.texto!]);
      if (!fonts.length) return null;
      const el = {
        type: "div",
        props: {
          style: { width: "960px", height: "560px", display: "flex", flexDirection: "column",
            justifyContent: "center", padding: "56px 64px", background: bg, color: fg },
          children: [
            { type: "div", props: { style: { fontFamily: prm.titulo, fontWeight: prm.pesoTitulo,
              fontSize: 64, lineHeight: 1.08, letterSpacing: "0.01em" },
              children: "América do Sul ÇÃõ — 27 sabores" } },
            { type: "div", props: { style: { fontFamily: prm.texto, fontWeight: prm.pesoTexto,
              fontSize: 26, lineHeight: 1.45, marginTop: 26, opacity: 0.92 },
              children: "Tradição, cuidado e presença em cada detalhe. Seg a sáb, 9h às 19h." } },
            { type: "div", props: { style: { display: "flex", justifyContent: "space-between",
              alignItems: "baseline", marginTop: 40, color: accent },
              children: [
                { type: "span", props: { style: { fontFamily: prm.texto, fontWeight: 500,
                  fontSize: 15, letterSpacing: "0.14em", textTransform: "uppercase" },
                  children: "estúdio · dese 2014" } },
                { type: "span", props: { style: { fontFamily: prm.titulo, fontWeight: prm.pesoTitulo,
                  fontSize: 20 },
                  children: "AaBbGgQqRr 0123456789" } },
              ] } },
          ],
        },
      };
      const res = new ImageResponse(el as never, { width: 960, height: 560, fonts });
      return Buffer.from(await res.arrayBuffer());
    })().catch(() => null);
    memCache.set(key, p);
  }
  const png = await p;
  return png ? { png, params: prm } : null;
}
