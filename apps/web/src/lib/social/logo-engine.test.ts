import { describe, it, expect } from "vitest";
import sharp from "sharp";
import {
  extractAdaptive, makeVariants, qualityCheck, bestLogoZone,
  borderStats, alphaStats, classifyRaster, haloPixels,
  hasRealAlpha, refineAlpha, estimateEdgeBg, type Raster,
} from "./logo-engine";
import { DEFAULT_LAB_BUDGET_USD, estimateRunCost, budgetExceeded } from "./logo-lab-budget";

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
    // o aro é opaco perto do topo (traço na borda do bbox aparado)
    expect(await alphaAt(r!.png, Math.round(r!.w / 2), Math.round(r!.h * 0.07))).toBeGreaterThan(200);
    // §5 topologia: o miolo BRANCO do anel é fundo → removido (anel ≠ disco)
    expect(r!.interiorRemoved).toBeGreaterThan(0);
    expect(await alphaAt(r!.png, Math.round(r!.w / 2), Math.round(r!.h / 2))).toBe(0);
    // e as letras DM sobrevivem como componentes opacos no miolo
    const { data, info } = await sharp(r!.png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let markMid = 0;
    for (let y = Math.round(info.height * 0.35); y < info.height * 0.65; y++)
      for (let x = Math.round(info.width * 0.35); x < info.width * 0.65; x++)
        if (data[(y * info.width + x) * info.channels + 3] > 200) markMid++;
    expect(markMid).toBeGreaterThan(300); // DM intacto
  });

  it("espaços vazados de letras (O, A) viram transparentes", async () => {
    const r = await extractAdaptive(await svgPng(LOGO_WHITE_ON_BLACK));
    // dentro do "O" de NOMA deve haver buraco real
    expect(r!.interiorRemoved).toBeGreaterThan(0);
    // mas a logo não virou um bloco transparente: há pixels opacos das letras
    const { data, info } = await sharp(r!.png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let opaque = 0;
    for (let i = 3; i < data.length; i += info.channels) if (data[i] > 200) opaque++;
    expect(opaque).toBeGreaterThan(500);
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

  it("borda suave presente OU aresta limpa (sem halo de fundo)", async () => {
    const r = await extractAdaptive(await svgPng(LOGO_BLACK_ON_WHITE));
    // Após trim a marca pode tocar a borda — o que NÃO pode é sobrar
    // pixel de cor-de-fundo opaco colado na marca (halo). Verificamos
    // que pixels quase-brancos não existem adjacente ao anel externo:
    const { data, info } = await sharp(r!.png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let whiteOpaque = 0;
    for (let i = 0; i + 3 < data.length; i += info.channels) {
      if (data[i + 3] > 200 && data[i] > 240 && data[i + 1] > 240 && data[i + 2] > 240) whiteOpaque++;
    }
    expect(whiteOpaque).toBe(0); // nenhum branco residual opaco na marca
  });
});

describe("logo-engine — variantes e QC", () => {
  it("variantes branca/preta preservam alpha E estrutura (anel ≠ disco)", async () => {
    const r = await extractAdaptive(await svgPng(LOGO_BLACK_ON_WHITE));
    const v = await makeVariants(r!.png);
    expect(v.branca.status).toBe("aprovada");
    expect(v.branca.png).toBeTruthy();
    // centro do anel = espaço negativo → transparente, NÃO disco sólido
    expect(await alphaAt(v.branca.png!, Math.round(r!.w / 2), Math.round(r!.h / 2))).toBe(0);
    expect(await alphaAt(v.preta.png!, 2, 2)).toBe(0);
    // o aro em si é opaco e branco
    const aro = await alphaAt(v.branca.png!, Math.round(r!.w / 2), Math.round(r!.h * 0.07));
    expect(aro).toBeGreaterThan(200);
  });

  it("MAR: placa vira mono mas letras viram knockout (estrutura por subtração)", async () => {
    const r = await extractAdaptive(await svgPng(LOGO_WHITE_INSIDE));
    const v = await makeVariants(r!.png);
    expect(v.branca.png).toBeTruthy();
    // na variante branca, letras MAR devem ser TRANSPARENTES (knockout)
    const { data, info } = await sharp(v.branca.png!).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let letterHoles = 0, plaqueWhite = 0;
    for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
      const i = (y * info.width + x) * info.channels;
      if (data[i + 3] < 30 && x > info.width * 0.2 && x < info.width * 0.8 && y > info.height * 0.3 && y < info.height * 0.7) letterHoles++;
      if (data[i + 3] > 200 && data[i] > 240) plaqueWhite++;
    }
    expect(letterHoles).toBeGreaterThan(50);  // as letras existem como vazado
    expect(plaqueWhite).toBeGreaterThan(500); // a placa é branca sólida
    expect(v.branca.status).toBe("revisao");   // marca 2-cores → revisar
  });

  it("DUO multicolorida → mono marcada indisponivel (não entrega defeito)", async () => {
    const r = await extractAdaptive(await svgPng(LOGO_MULTICOLOR));
    const v = await makeVariants(r!.png);
    expect(v.branca.png).toBeNull();
    expect(v.branca.status).toBe("indisponivel");
    expect(v.preta.status).toBe("indisponivel");
  });

  it("QC: logo nítida → confiança local alta; borrada → problema", async () => {
    const r = await extractAdaptive(await svgPng(LOGO_BLACK_ON_WHITE));
    const qc = await qualityCheck(r!.png);
    expect(qc.confiancaLocal).toBeGreaterThan(0.55);
    expect(qc.cores.length).toBeGreaterThan(0);
  });
});

describe("logo-engine — decontaminação de borda (anti-halo)", () => {
  it("NENHUM pixel opaco cor-de-fundo adjacente à transparência (halo = 0)", async () => {
    // SVG renderiza com antialiasing real — a borda tem pixels cinza de
    // transição; após a extração nenhum pode ficar opaco e esbranquiçado.
    const r = await extractAdaptive(await svgPng(LOGO_BLACK_ON_WHITE));
    expect(r).toBeTruthy();
    const halo = await haloPixels(r!.png, r!.bg);
    expect(halo).toBeLessThanOrEqual(10); // tolerância p/ cantos isolados
  });

  it("pixels de borda recuperam a COR da marca, não cinza do fundo", async () => {
    const r = await extractAdaptive(await svgPng(LOGO_BLACK_ON_WHITE));
    const { data, info } = await sharp(r!.png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    // pixels semi-transparentes de borda devem ser ESCUROS (cor da marca
    // decontaminada), nunca acinzentados — é isso que elimina o halo
    // branco quando a logo vai para um fundo escuro.
    let partial = 0, darkPartial = 0;
    for (let i = 0; i + 3 < data.length; i += info.channels) {
      const a = data[i + 3];
      if (a > 20 && a < 240) {
        partial++;
        if (data[i] < 110 && data[i + 1] < 110 && data[i + 2] < 110) darkPartial++;
      }
    }
    expect(partial).toBeGreaterThan(50);            // antialiasing preservado
    expect(darkPartial / partial).toBeGreaterThan(0.9); // todos escuros
  });

  it("placa clara legítima ≠ halo: #f0f0f0 sobre branco sobrevive inteira", async () => {
    // elemento claro da marca (próximo mas ≠ do fundo): a decontaminação
    // não pode devorá-lo e a métrica de halo não pode acusá-lo — é o que
    // diferencia "filete/contorno claro intencional" de resíduo.
    const plaque = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400">
      <rect width="400" height="400" fill="#ffffff"/>
      <rect x="80" y="120" width="240" height="160" rx="20" fill="#f0f0f0"/>
      <text x="200" y="225" font-size="64" font-family="sans-serif" text-anchor="middle" fill="#1b3a5c">OK</text>
    </svg>`;
    const r = await extractAdaptive(await svgPng(plaque));
    expect(r).toBeTruthy();
    const halo = await haloPixels(r!.png, r!.bg);
    expect(halo).toBeLessThanOrEqual(10);
    // a placa clara continua presente e opaca
    const { data, info } = await sharp(r!.png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let lightOpaque = 0;
    for (let i = 0; i + 3 < data.length; i += info.channels) {
      if (data[i + 3] > 200 && data[i] > 220 && data[i + 1] > 220 && data[i + 2] > 220) lightOpaque++;
    }
    expect(lightOpaque).toBeGreaterThan(5000); // placa 240×160 preservada
  });

  it("halo também é zerado em logo clara sobre fundo escuro", async () => {
    const r = await extractAdaptive(await svgPng(LOGO_WHITE_ON_BLACK));
    const halo = await haloPixels(r!.png, r!.bg, 60); // bg #0d1b2a escuro
    expect(halo).toBeLessThanOrEqual(10);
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

describe("logo-lab — pós-processamento adaptativo e orçamento (V3)", () => {
  it("hasRealAlpha distingue opaco de transparente", async () => {
    expect(await hasRealAlpha(await svgPng(LOGO_BLACK_ON_WHITE))).toBe(false);
    expect(await hasRealAlpha(await svgPng(LOGO_TRANSPARENT))).toBe(true);
  });

  it("saída generativa JÁ transparente e limpa → refineAlpha não toca (§7)", async () => {
    const r = await refineAlpha(await svgPng(LOGO_TRANSPARENT));
    expect(r.metodo).toBe("alpha_nativo");
    expect(r.ops[0]).toContain("nenhuma"); // não destruir um bom resultado
    expect(await alphaAt(r.png, 2, 2)).toBe(0);
    // marca vermelha intacta no centro
    const [rr, gg, bb] = await rgbAt(r.png, Math.round(400 / 2), Math.round(400 / 2));
    expect(rr).toBeGreaterThan(180); expect(gg).toBeLessThan(120); expect(bb).toBeLessThan(120);
  });

  it("saída opaca (fundo sólido controlado) → refineAlpha extrai o fundo", async () => {
    const r = await refineAlpha(await svgPng(LOGO_BLACK_ON_WHITE));
    expect(r.ops[0]).toContain("extractAdaptive");
    expect(await alphaAt(r.png, 2, 2)).toBe(0);
    expect(r.metodo).not.toBe("falhou");
  });

  it("transparente com halo herdado → só decontamina, sem reextrair (adaptativo)", async () => {
    // disco escuro cercado por anel branco opaco = halo típico de recorte ruim
    const haloed = await svgPng(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400">
      <circle cx="200" cy="200" r="150" fill="#ffffff"/>
      <circle cx="200" cy="200" r="110" fill="#1b3a5c"/>
    </svg>`);
    expect(await hasRealAlpha(haloed)).toBe(true);
    const r = await refineAlpha(haloed);
    expect(r.metodo).toBe("alpha_nativo");
    // resíduo espesso → exteriorFill remove o anel; matting cobre o resto
    expect(r.ops.join(" ")).toMatch(/exteriorFill|decontaminateEdges/);
    expect(r.haloBefore).toBeGreaterThan(40);
    expect(r.haloAfter).toBeLessThanOrEqual(15);
    expect(r.antesContorno).toBeTruthy(); // estágio intermediário persistido (§10.4)
    // marca escura preservada
    const [rr, gg, bb] = await rgbAt(r.png, 200, 200);
    expect(rr).toBeLessThan(80); expect(bb).toBeGreaterThan(60);
  });

  it("estimateEdgeBg devolve a cor dominante da borda (resíduo ou marca)", async () => {
    // numa logo limpa, a cor dominante da borda É a cor da própria marca
    // (#e53946) — o discriminador interior-vs-borda é quem decide se é
    // resíduo; a função só reporta o que domina a borda.
    const clean = await asRaster(await svgPng(LOGO_TRANSPARENT));
    const edge = estimateEdgeBg(clean);
    expect(edge).toBeTruthy();
    expect(edge![0]).toBeGreaterThan(180); // vermelho do disco
    expect(edge![1]).toBeLessThan(120);
    // numa logo multicolorida sem cor dominante na borda → null
    const busy = await asRaster(await svgPng(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400">
      ${Array.from({ length: 16 }, (_, i) => `<rect x="${20 + (i % 4) * 95}" y="${20 + Math.floor(i / 4) * 95}" width="80" height="80" fill="hsl(${i * 40},70%,50%)"/>`).join("")}
    </svg>`));
    expect(estimateEdgeBg(busy)).toBeNull();
  });

  it("orçamento §9: estimativa por qualidade e bloqueio acima do teto", () => {
    expect(DEFAULT_LAB_BUDGET_USD).toBe(0.15);
    expect(estimateRunCost(0.11, "high")).toBeCloseTo(0.143, 3);
    expect(estimateRunCost(0.14, "medium")).toBeCloseTo(0.14, 3);
    expect(estimateRunCost(0.11, "low")).toBeCloseTo(0.066, 3);
    expect(budgetExceeded(0.143, 0.15)).toBe(false);  // cabe → executa
    expect(budgetExceeded(0.2, 0.15)).toBe(true);     // remove.bg → bloqueado
    expect(budgetExceeded(0.169, 0.15)).toBe(true);   // gemini high → bloqueado
  });
});

describe("logo V3 — empacotamento e contratos de produção", () => {
  it("ZIP store-only: estrutura válida e dados íntegros", async () => {
    const { zipStore, crc32 } = await import("../zip-store");
    const f1 = Buffer.from("PNGDATA-1".repeat(40));
    const f2 = Buffer.from("PNGDATA-2".repeat(64));
    const zip = zipStore([
      { name: "logo-original.png", data: f1 },
      { name: "logo-transparente.png", data: f2 },
    ]);
    // assinaturas
    expect(zip.readUInt32LE(0)).toBe(0x04034b50);                       // local header
    expect(zip.readUInt32LE(zip.length - 22)).toBe(0x06054b50);        // EOCD
    expect(zip.readUInt16LE(zip.length - 22 + 10)).toBe(2);            // 2 entradas
    // primeiro arquivo: nome + dados íntegros logo após o header
    const nameLen = zip.readUInt16LE(26);
    expect(zip.subarray(30, 30 + nameLen).toString()).toBe("logo-original.png");
    const d1 = zip.subarray(30 + nameLen, 30 + nameLen + f1.length);
    expect(d1.equals(f1)).toBe(true);
    // CRC registrado confere com o conteúdo
    expect(zip.readUInt32LE(14)).toBe(crc32(f1));
    // segundo local header começa após o primeiro arquivo
    const off2 = 30 + nameLen + f1.length;
    expect(zip.readUInt32LE(off2)).toBe(0x04034b50);
    const nameLen2 = zip.readUInt16LE(off2 + 26);
    expect(zip.subarray(off2 + 30, off2 + 30 + nameLen2).toString()).toBe("logo-transparente.png");
    expect(zip.subarray(off2 + 30 + nameLen2, off2 + 30 + nameLen2 + f2.length).equals(f2)).toBe(true);
  });

  it("variante em 'revisao' nunca vira 'aprovada' silenciosamente", async () => {
    // marca 2-cores com knockout → revisao; o gate do UCF (applyLogoSmart)
    // só compõe variantes com status 'aprovada' — garantido por status.
    const r = await extractAdaptive(await svgPng(LOGO_MULTICOLOR));
    const v = await makeVariants(r!.png);
    for (const st of [v.branca.status, v.preta.status]) {
      expect(["revisao", "indisponivel"]).toContain(st); // dúvida → não oferece
    }
  });
});

describe("logo V3 — contratos de segurança (guardas estáticas)", () => {
  it("rota do cliente filtra por usuário e rate-limita ações", async () => {
    const { readFileSync } = await import("fs");
    const { resolve } = await import("path");
    const src = readFileSync(
      resolve(__dirname, "../../app/api/social/logo/route.ts"), "utf8");
    // isolamento de workspace: workspace só é acessado pelo dono
    expect(src).toContain('.eq("user_id", session.user.id)');
    // rate limit em ações (inclui remove_bg = chamada paga)
    expect(src).toContain('authRateLimit("app-action"');
    // aprovação manual existe como ação explícita
    expect(src).toContain('"approve"');
  });

  it("motor V3 usa apenas GPT Sunburst + Faithful V1 + fallback gratuito", async () => {
    const { readFileSync } = await import("fs");
    const { resolve } = await import("path");
    const src = readFileSync(resolve(__dirname, "./logo.ts"), "utf8");
    expect(src).toContain('openai/gpt-image-2.6-sunburst');      // único modelo de produção
    expect(src).toContain("PROMPT_FAITHFUL_V1");                 // preset oficial
    expect(src).not.toContain("gemini-3-pro-image");             // Gemini só no lab
    expect(src).toContain("v3_rodando_em");                      // anti-duplicidade
    expect(src).toContain("reconstruida_ia");                    // IA nunca auto-oficial
    // orçamento consultado antes da chamada paga
    expect(src.indexOf("budgetExceeded(est, orcamento)")).toBeLessThan(src.indexOf("processLogoFileGenerative(admin"));
  });
});
