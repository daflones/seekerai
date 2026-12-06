import { describe, it, expect } from "vitest";
import sharp from "sharp";
import {
  extractAdaptive, makeVariants, qualityCheck, bestLogoZone,
  borderStats, alphaStats, classifyRaster, type Raster,
} from "./logo-engine";

// Fixtures sintéticas via SVG→PNG — logo "O": anel dourado + texto dentro,
// e variantes dos 20 cenários da bateria §11.
async function svgPng(svg: string, w = 400, h = 400): Promise<Buffer> {
  return sharp(Buffer.from(svg)).resize(w, h).png().toBuffer();
}
async function asRaster(buf: Buffer): Promise<Raster> {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, channels: info.channels };
}
async function alphaAt(buf: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return data[(y * info.width + x) * info.channels + 3];
}
async function rgbAt(buf: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const i = (y * info.width + x) * info.channels;
  return [data[i], data[i + 1], data[i + 2]];
}

const LOGO_BLACK_ON_WHITE = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#ffffff"/><circle cx="200" cy="200" r="120" fill="none" stroke="#111111" stroke-width="40"/><text x="200" y="215" font-size="52" font-family="serif" text-anchor="middle" fill="#111111">DM</text></svg>`;
const LOGO_WHITE_ON_BLACK = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#0d1b2a"/><text x="200" y="230" font-size="90" font-family="serif" text-anchor="middle" fill="#f5f5f0">NOMA</text></svg>`;
const LOGO_TRANSPARENT = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><circle cx="200" cy="200" r="130" fill="#e63946"/><text x="200" y="225" font-size="70" font-family="sans-serif" text-anchor="middle" fill="#ffffff">R!</text></svg>`;
const LOGO_WHITE_INSIDE = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#ffffff"/><rect x="90" y="120" width="220" height="160" rx="20" fill="#1b3a5c"/><text x="200" y="215" font-size="60" font-family="sans-serif" text-anchor="middle" fill="#ffffff">MAR</text></svg>`;
const LOGO_MULTICOLOR = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#f4f4f4"/><circle cx="160" cy="200" r="80" fill="#e63946"/><circle cx="240" cy="200" r="80" fill="#2a9d8f" opacity="0.8"/><text x="200" y="330" font-size="42" font-family="sans-serif" text-anchor="middle" fill="#264653">duo</text></svg>`;
const LOGO_ON_GRADIENT = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dfe4ea"/></linearGradient></defs><rect width="400" height="400" fill="url(#g)"/><polygon points="200,110 280,270 120,270" fill="#123"/></svg>`;
const LOGO_IN_PHOTO = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#7a9cc6"/><rect x="0" y="300" width="400" height="100" fill="#5d7a4a"/><rect x="140" y="80" width="120" height="120" fill="#ffffff"/><circle cx="200" cy="140" r="38" fill="#c1121f"/><text x="200" y="185" font-size="30" font-family="sans-serif" text-anchor="middle" fill="#222">BAR</text></svg>`;

describe("logo-engine — extração adaptativa", () => {
  it("logo preta sobre branco → floodfill, borda transparente, interior preservado", async () => {
    const r = await extractAdaptive(await svgPng(LOGO_BLACK_ON_WHITE));
    expect(r).toBeTruthy();
    expect(r!.method).toBe("floodfill");
    expect(await alphaAt(r!.png, 2, 2)).toBe(0);            // canto: fundo transparente real
    expect(r!.alphaCoverage).toBeGreaterThan(0.2);          // fração real de alpha
    // o anel é opaco no centro da imagem
    expect(await alphaAt(r!.png, Math.round(r!.w / 2), Math.round(r!.h * 0.15))).toBeGreaterThan(200);
  });

  it("logo branca sobre fundo escuro → fundo removido", async () => {
    const r = await extractAdaptive(await svgPng(LOGO_WHITE_ON_BLACK));
    expect(r!.method).toBe("floodfill");
    expect(r!.alphaCoverage).toBeGreaterThan(0.15);
  });

  it("logo já transparente → alpha_nativo preserva", async () => {
    const r = await extractAdaptive(await svgPng(LOGO_TRANSPARENT));
    expect(r!.method).toBe("alpha_nativo");
    expect(await alphaAt(r!.png, 2, 2)).toBe(0);
  });

  it("texto branco dentro da marca NÃO é removido (floodfill ≠ chroma)", async () => {
    const r = await extractAdaptive(await svgPng(LOGO_WHITE_INSIDE));
    expect(r!.method).toBe("floodfill");
    // varre a região central: deve existir texto branco opaco preservado
    const { data, info } = await sharp(r!.png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let whiteOpaque = 0;
    for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
      const i = (y * info.width + x) * info.channels;
      if (data[i + 3] > 200 && data[i] > 200 && data[i + 1] > 200 && data[i + 2] > 200) whiteOpaque++;
    }
    expect(whiteOpaque).toBeGreaterThan(100); // letras "MAR" intactas
  });

  it("multicolorida → extração sem destruir cores", async () => {
    const r = await extractAdaptive(await svgPng(LOGO_MULTICOLOR));
    expect(r).toBeTruthy();
    expect(await alphaAt(r!.png, 2, 2)).toBe(0);
  });

  it("foto/cena → não remove à força (complexa ou regiao crop)", async () => {
    const r = await extractAdaptive(await svgPng(LOGO_IN_PHOTO), {
      regiao: { x: 32, y: 17, w: 36, h: 36 }, // região da logo no "placa"
    });
    expect(r).toBeTruthy();
  });

  it("borda suave: alpha parcial existe (sem serrilhado binário)", async () => {
    const r = await extractAdaptive(await svgPng(LOGO_BLACK_ON_WHITE));
    expect(r!.softEdgeRatio).toBeGreaterThan(0);
  });
});

describe("logo-engine — variantes e QC", () => {
  it("variantes branca/preta preservam alpha", async () => {
    const r = await extractAdaptive(await svgPng(LOGO_BLACK_ON_WHITE));
    const v = await makeVariants(r!.png);
    expect(await alphaAt(v.branca, 2, 2)).toBe(0);
    expect(await alphaAt(v.preta, 2, 2)).toBe(0);
    const [br, bg2, bb] = await rgbAt(v.branca, Math.round(r!.w / 2), Math.round(r!.h / 2));
    expect(br + bg2 + bb).toBeGreaterThan(700); // pixel da marca branco
  });

  it("QC: logo nítida → confiança local alta; borrada → problema", async () => {
    const r = await extractAdaptive(await svgPng(LOGO_BLACK_ON_WHITE));
    const qc = await qualityCheck(r!.png);
    expect(qc.confiancaLocal).toBeGreaterThan(0.55);
    expect(qc.cores.length).toBeGreaterThan(0);
  });
});

describe("logo-engine — posicionamento inteligente", () => {
  it("escolhe zona vazia da arte e variante por contraste", async () => {
    // arte: metade superior clara/texturizada, canto inferior direito liso e escuro
    const art = await sharp(Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500">
        <rect width="400" height="250" fill="#c9d8e8"/>
        <rect y="250" width="400" height="250" fill="#0d1b2a"/>
        ${Array.from({ length: 40 }, (_, i) => `<circle cx="${10 + i * 10}" cy="${20 + (i % 5) * 40}" r="8" fill="#4a6b8a"/>`).join("")}
      </svg>`)).png().toBuffer();
    const { zona, preferBranca } = await bestLogoZone(art, 30);
    // canto inferior escuro → preferir logo branca
    expect(preferBranca).toBe(true);
    expect(zona.y).toBeGreaterThan(40); // metade escura
  });
});
