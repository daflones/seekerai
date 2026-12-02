import { describe, expect, it } from "vitest";

// v3 — refinamento do motor criativo: versionamento de prompts,
// rubrica de avaliação v3, hash perceptual e memória (funções puras).
// Sem chamadas de API — só parsing/hashing local.

describe("artprompts — versionamento", () => {
  it("normalizePromptVersion mapeia v1/v2 e default v3", async () => {
    const { normalizePromptVersion } = await import("./artprompts");
    expect(normalizePromptVersion("v1")).toBe("v1");
    expect(normalizePromptVersion("v2")).toBe("v2");
    expect(normalizePromptVersion("v3")).toBe("v3");
    expect(normalizePromptVersion("")).toBe("v3");
    expect(normalizePromptVersion("abc")).toBe("v3");
    expect(normalizePromptVersion(undefined)).toBe("v3");
  });

  it("adSystemV3 inclui doutrinas v3 e respeita flags", async () => {
    const { adSystemV3 } = await import("./artprompts");
    const p = adSystemV3({ aspect: "1:1", composite: false, protectedIdx: [], nicho: "gastronomia", hasLogo: true });
    expect(p).toContain("DIRETOR DE ARTE");
    expect(p).toContain("TIPOGRAFIA PROFISSIONAL");
    expect(p).toContain("PRIORIDADE DAS REFERÊNCIAS");
    expect(p).toContain("DESIGN CLEAN");
    expect(p).toContain("PALETA INTELIGENTE");
    expect(p).toContain("logo_zona");
    expect(p).toContain("MEMÓRIA CRIATIVA");
    const semLogo = adSystemV3({ aspect: "1:1", composite: false, protectedIdx: [], nicho: "academia", hasLogo: false });
    expect(semLogo).not.toContain("logo_zona");
    expect(semLogo).toContain("dinâmica");
  });

  it("adSystemV1 preservado verbatim (rollback)", async () => {
    const { adSystemV1 } = await import("./artprompts");
    const p = adSystemV1({ aspect: "1:1", composite: false, protectedIdx: [] });
    expect(p).toContain("BRIEFING VISUAL completo");
    expect(p).not.toContain("MEMÓRIA CRIATIVA");
  });
});

describe("artgen — rubrica v3", () => {
  it("reviewPromptV3 lista novos critérios e falhas críticas", async () => {
    const { reviewPromptV3 } = await import("./artgen");
    const p = reviewPromptV3("EXTRA");
    expect(p).toContain("tipografia");
    expect(p).toContain("fidelidade_refs");
    expect(p).toContain("sombra tipográfica");
    expect(p).toContain("referência manual obrigatória ignorada");
    expect(p).toContain("EXTRA");
  });

  it("parseReviewV3 recalcula o total com pesos v3", async () => {
    const { parseReviewV3 } = await import("./artgen");
    const json = JSON.stringify({
      scores: {
        tipografia: 10, diagramacao: 10, direcao_arte: 10, fotografia: 10,
        originalidade: 10, fidelidade_refs: 10, identidade_marca: 10,
        densidade_texto: 10, qualidade_publicitaria: 10,
      },
      total: 99, // fora de 0-10 → usa média ponderada
      critical: [], fixes: [],
    });
    const r = parseReviewV3(json);
    expect(r).not.toBeNull();
    expect(r!.total).toBeCloseTo(10, 5);

    const fraco = parseReviewV3(JSON.stringify({
      scores: {
        tipografia: 2, diagramacao: 2, direcao_arte: 4, fotografia: 9,
        originalidade: 3, fidelidade_refs: 2, identidade_marca: 5,
        densidade_texto: 4, qualidade_publicitaria: 4,
      },
      critical: ["sombra tipográfica pesada"], fixes: ["remova a sombra"],
    }));
    // foto bonita (9) não salva tipografia fraca — total fica baixo
    expect(fraco!.total).toBeLessThan(5);
    expect(fraco!.critical).toContain("sombra tipográfica pesada");
  });
});

describe("phash — hash perceptual", () => {
  it("hammingHex compara hashes iguais/diferentes", async () => {
    const { hammingHex } = await import("./phash");
    expect(hammingHex("00ff", "00ff")).toBe(0);
    expect(hammingHex("0000", "ffff")).toBe(16);
    expect(hammingHex("00", "0000")).toBe(999);
  });

  it("aHashPng gera hash estável e distingue imagens", async () => {
    const { aHashPng } = await import("./phash");
    const sharp = (await import("sharp")).default;
    // metade esquerda preta vs metade superior preta — composições distintas
    const mk = async (composite: "h" | "v") => {
      const base = sharp({ create: { width: 64, height: 64, channels: 3, background: "#fff" } });
      const region = composite === "h"
        ? { input: Buffer.from(`<svg width="64" height="64"><rect width="32" height="64" fill="#000"/></svg>`), top: 0, left: 0 }
        : { input: Buffer.from(`<svg width="64" height="64"><rect width="64" height="32" fill="#000"/></svg>`), top: 0, left: 0 };
      return base.composite([region]).png().toBuffer();
    };
    const a = await mk("h"); const b = await mk("h"); const c = await mk("v");
    const h1 = await aHashPng(a);
    const h2 = await aHashPng(b);
    const h3 = await aHashPng(c);
    expect(h1).toBeTruthy();
    expect(h1).toBe(h2); // determinístico
    expect(h1!.length).toBe(64); // 256 bits em hex
    expect(h3).toBeTruthy();
    const { hammingHex } = await import("./phash");
    expect(hammingHex(h1!, h3!)).toBeGreaterThan(60); // layouts diferentes divergem
    expect(hammingHex(h1!, h2!)).toBe(0); // mesma arte → distância zero
  });
});

describe("brandkit-prompts — versionamento do strategist", () => {
  it("normalizeBrandKitVersion mapeia v1-v4 e default v4", async () => {
    const { normalizeBrandKitVersion } = await import("./brandkit-prompts");
    expect(normalizeBrandKitVersion("v1")).toBe("v1");
    expect(normalizeBrandKitVersion("v2")).toBe("v2");
    expect(normalizeBrandKitVersion("v3")).toBe("v3");
    expect(normalizeBrandKitVersion("v4")).toBe("v4");
    expect(normalizeBrandKitVersion("")).toBe("v4");
    expect(normalizeBrandKitVersion("xyz")).toBe("v4");
  });

  it("v2 exige identidade identificada, combinações contextuais e direções", async () => {
    const { BRANDKIT_SYSTEM_V2 } = await import("./brandkit-prompts");
    expect(BRANDKIT_SYSTEM_V2).toContain("identidade_identificada");
    expect(BRANDKIT_SYSTEM_V2).toContain("combinacoes");
    expect(BRANDKIT_SYSTEM_V2).toContain("direcoes_criativas");
    expect(BRANDKIT_SYSTEM_V2).toContain("PRINCÍPIOS de qualidade");
    expect(BRANDKIT_SYSTEM_V2).toContain("OPCIONAL");
    expect(BRANDKIT_SYSTEM_V2).not.toContain('"exemplos": ["2 frases'); // sem exemplos que induzem repetição
  });

  it("v1 preservado verbatim (rollback)", async () => {
    const { BRANDKIT_SYSTEM_V1 } = await import("./brandkit-prompts");
    expect(BRANDKIT_SYSTEM_V1).toContain("Brand Strategist");
    expect(BRANDKIT_SYSTEM_V1).not.toContain("identidade_identificada\": {");
    expect(BRANDKIT_SYSTEM_V1).not.toContain("direcoes_criativas");
  });

  it("allowlist de fontes do v2 existe no ART_FONTS", async () => {
    const { ART_FONTS } = await import("./fonts-list");
    const set = new Set<string>(ART_FONTS);
    for (const f of ["Cormorant Garamond", "Bodoni Moda", "Manrope",
      "Space Grotesk", "Plus Jakarta Sans", "Figtree", "Urbanist",
      "IBM Plex Sans", "Source Sans 3", "Barlow", "Work Sans"]) {
      expect(set.has(f), f).toBe(true);
    }
    expect(set.has("General Sans")).toBe(false); // Fontshare — fora do loader
  });
});

describe("brandkit — validação determinística", () => {
  const base = {
    cores: {
      primaria: "#005C60", secundaria: "#779C94", destaque: "#B96F51",
      fundo_claro: "#F5F0E7", fundo_escuro: "#222C2A", texto: "#222C2A",
    },
    fontes: { titulo: "Cormorant Garamond", texto: "Manrope" },
    direcao_arte: { fazer: ["tipografia hierarquizada"], evitar: ["selo sem função"], fotografia: "luz natural plausível" },
    combinacoes: [
      { contexto: "clara", fundo: "#F5F0E7", titulos: "#005C60", textos: "#222C2A", destaque: "#B96F51" },
    ],
  };

  it("kit bem formado não gera issues", async () => {
    const { validateBrandKit } = await import("./brandkit-prompts");
    expect(validateBrandKit(base)).toEqual([]);
  });

  it("detecta hex inválido, cor fora da paleta, contraste baixo, fonte desconhecida", async () => {
    const { validateBrandKit } = await import("./brandkit-prompts");
    const bad = JSON.parse(JSON.stringify(base)) as Record<string, unknown>;
    (bad.cores as Record<string, unknown>).primaria = "vermelho";
    bad.combinacoes = [
      { fundo: "#111111", titulos: "#121212", destaque: "#FF00FF" },
    ];
    bad.fontes = { titulo: "Comic Sans", texto: "Manrope" };
    const issues = validateBrandKit(bad);
    const campos = issues.map((i) => i.campo + i.problema).join("|");
    expect(campos).toContain("cores.primaria");
    expect(campos).toContain("contraste");
    expect(campos).toContain("fora da paleta");
    expect(campos).toContain("allowlist");
  });

  it("flaga laranja saturado demais e cena de publicação na identidade", async () => {
    const { validateBrandKit } = await import("./brandkit-prompts");
    const bad = JSON.parse(JSON.stringify(base)) as Record<string, unknown>;
    (bad.cores as Record<string, unknown>).destaque = "#FF7F00"; // o "coral" laranja do V6
    (bad.direcao_arte as Record<string, unknown>).fotografia = "prato centralizado com pôr do sol e violão ao fundo";
    const issues = validateBrandKit(bad);
    expect(issues.some((i) => i.problema.includes("saturad"))).toBe(true);
    expect(issues.some((i) => i.problema.includes("publicação"))).toBe(true);
  });

  it("contrastRatio: preto×branco = 21, iguais = 1", async () => {
    const { contrastRatio } = await import("./brandkit-prompts");
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
    expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBeCloseTo(1, 5);
  });
});
