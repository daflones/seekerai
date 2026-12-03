import { describe, expect, it } from "vitest";

const KIT = (sel: number) => ({
  cores: {
    propostas: [
      { nome: "Maré", personalidade: "sensorial", harmonia: "analoga",
        cores: { primaria: "#0e5a5a", destaque: "#e0885a", fundo_claro: "#f5efe4", fundo_escuro: "#1c2a28", texto: "#20302e" },
        auxiliares: ["#d8c9a8"],
        combinacoes: [{ contexto: "escura", fundo: "#1c2a28", titulos: "#f5efe4", textos: "#d8c9a8", destaque: "#e0885a" }] },
      { nome: "Tinta", cores: { primaria: "#7a1f2b", destaque: "#f0b429", fundo_claro: "#faf7f0", fundo_escuro: "#241b1e", texto: "#2e2225" } },
    ],
    selecionada: sel, recomendada: 0,
  },
});

describe("colorDistance — distância perceptual OKLab", () => {
  it("idênticas = 0; quase iguais < 0.05; distintas > 0.3", async () => {
    const { colorDistance } = await import("./color-kit");
    expect(colorDistance("#112233", "#112233")).toBe(0);
    expect(colorDistance("#112233", "#112234")).toBeLessThan(0.05);
    expect(colorDistance("#112233", "#ee3344")).toBeGreaterThan(0.3);
  });
});

describe("normalizeKitCores — deriva campos legados da proposta vigente", () => {
  it("selecionada > recomendada; legados refletem a paleta dela", async () => {
    const { normalizeKitCores } = await import("./color-kit");
    const c = normalizeKitCores(KIT(1).cores);
    expect(c.primaria).toBe("#7a1f2b");
    expect(c.fundo_escuro).toBe("#241b1e");
    expect(c.selecionada).toBe(1);
    const c0 = normalizeKitCores(KIT(0).cores);
    expect(c0.primaria).toBe("#0e5a5a");
    expect(c0.auxiliares).toEqual(["#d8c9a8"]);
  });
  it("kit legado sem propostas passa intacto", async () => {
    const { normalizeKitCores } = await import("./color-kit");
    const c = normalizeKitCores({ primaria: "#005C60", texto: "#222" });
    expect(c.primaria).toBe("#005C60");
    expect(c.propostas).toBeUndefined();
  });
});

describe("colorDigestForAD — identidade cromática p/ diretor de arte", () => {
  it("leva paleta vigente, personalidade, combos e regras — não só HEX", async () => {
    const { colorDigestForAD } = await import("./color-kit");
    const d = colorDigestForAD(KIT(0));
    expect(d).toContain("#0e5a5a");
    expect(d).toContain("sensorial");
    expect(d).toContain("combinações autorizadas");
    expect(d).toContain("não tonalize");
    const d1 = colorDigestForAD(KIT(1));
    expect(d1).toContain("#7a1f2b");
    expect(d1).not.toContain("#0e5a5a");
    expect(colorDigestForAD({})).toBe("");
  });
  it("kit legado (só papéis top-level) também gera digest", async () => {
    const { colorDigestForAD } = await import("./color-kit");
    const d = colorDigestForAD({ cores: { primaria: "#005C60", fundo_claro: "#f5f0e7", fundo_escuro: "#222c2a", texto: "#222c2a" } });
    expect(d).toContain("primaria #005c60"); // normalizado minúsculo
  });
});

describe("repairKitCores — reparo determinístico", () => {
  it("remove auxiliares inválidos e redundantes, registrando fixes", async () => {
    const { repairKitCores } = await import("./color-kit");
    const { cores, fixes } = repairKitCores({
      auxiliares: ["#aabbcc", "#aabcce", "notacolor", "#dd4400"],
    });
    expect(cores.auxiliares).toEqual(["#aabbcc", "#dd4400"]);
    expect(fixes).toHaveLength(2);
  });
  it("por proposta: extrai HEX de auxiliar anotado e remapeia combo fora da paleta", async () => {
    const { repairKitCores } = await import("./color-kit");
    const { cores, fixes } = repairKitCores({
      propostas: [{
        nome: "V13",
        cores: { primaria: "#00b2a9", secundaria: "#06776a", destaque: "#ff5722",
          fundo_claro: "#ffffff", fundo_escuro: "#4caf50", texto: "#000000" },
        auxiliares: ["#ffa500 — destaque quente"],
        combinacoes: [
          { fundo: "#4caf50", titulos: "#ffffff", textos: "#000000", destaque: "#ff6347" },
        ],
      }, {
        cores: { primaria: "#7a1f2b", fundo_claro: "#faf7f0", fundo_escuro: "#241b1e", texto: "#2e2225" },
      }],
      selecionada: 0,
    });
    const p = (cores.propostas as Record<string, unknown>[])[0];
    expect(p.auxiliares).toEqual(["#ffa500"]);
    // #ff6347 (auxiliar fantasma anotado) → remapeado p/ a cor mais próxima da paleta
    const combo = (p.combinacoes as Record<string, unknown>[])[0];
    expect(combo.destaque).toBe("#ff5722");
    // #4caf50 não é fundo escuro → substituído pelo escuro disponível (#06776a…)
    // ou, se nenhum escuro existir, a proposta é invalidada
    const fe = (p.cores as Record<string, unknown>).fundo_escuro;
    expect(fe === "#4caf50" ? p.invalida : true).toBeTruthy();
    expect(fixes.join("|")).toContain("fora da paleta");
  });
  it("marca proposta inválida sem fundo escuro possível e nunca a deixa vigente", async () => {
    const { repairKitCores, normalizeKitCores } = await import("./color-kit");
    const { cores } = repairKitCores({
      propostas: [{
        cores: { primaria: "#00b2a9", destaque: "#ff5722",
          fundo_claro: "#ffffff", fundo_escuro: "#ffee55", texto: "#000000" },
      }, {
        cores: { primaria: "#7a1f2b", fundo_claro: "#faf7f0", fundo_escuro: "#241b1e", texto: "#2e2225" },
      }],
      selecionada: 0,
    });
    const p0 = (cores.propostas as Record<string, unknown>[])[0];
    expect(p0.invalida).toBeTruthy();
    const norm = normalizeKitCores(cores);
    expect(norm.selecionada).toBe(1); // vigente = primeira válida
    expect(norm.primaria).toBe("#7a1f2b");
  });
  it("semântica: validador flaga fundo_escuro claro", async () => {
    const { validateBrandKit } = await import("./brandkit-prompts");
    const kit = {
      schema_v: "v4",
      cores: {
        propostas: [
          { cores: { primaria: "#112233", fundo_claro: "#f5f5f5", fundo_escuro: "#4caf50", texto: "#1c1c1c" } },
          { cores: { primaria: "#7a1f2b", fundo_claro: "#faf7f0", fundo_escuro: "#241b1e", texto: "#2e2225" } },
        ],
        recomendada: 0,
      },
      combinacoes: [{ contexto: "clara", fundo: "#f5f5f5", titulos: "#112233", textos: "#1c1c1c" }],
      direcao_arte: { fazer: ["x"] },
      fontes: { titulo: "Lora", texto: "Inter" },
    };
    const issues = validateBrandKit(JSON.parse(JSON.stringify(kit)));
    const blob = issues.map((i) => i.campo + i.problema).join("|");
    expect(blob).toContain("fundo_escuro");
    expect(issues.some((i) => i.sev === "critico")).toBe(true);
  });
});

describe("validateBrandKit — regras cromáticas", () => {
  it("flaga redundância OKLab e combo fora da proposta", async () => {
    const { validateBrandKit } = await import("./brandkit-prompts");
    const kit = {
      schema_v: "v4",
      cores: {
        primaria: "#112233", auxiliares: ["#112234"],
        propostas: [
          { cores: { primaria: "#112233", fundo_claro: "#f5f5f5", fundo_escuro: "#1c1c1c", texto: "#1c1c1c" },
            combinacoes: [{ fundo: "#1c1c1c", titulos: "#99ff99", textos: "#f5f5f5" }] },
          { cores: { primaria: "#7a1f2b", fundo_claro: "#faf7f0", fundo_escuro: "#241b1e", texto: "#2e2225" } },
        ],
        recomendada: 0,
      },
      combinacoes: [{ contexto: "clara", fundo: "#f5f5f5", titulos: "#112233", textos: "#1c1c1c", destaque: "#112233" }],
      direcao_arte: { fazer: ["x"] },
      fontes: { titulo: "Lora", texto: "Inter" },
    };
    const issues = validateBrandKit(JSON.parse(JSON.stringify(kit)));
    const campos = issues.map((i) => i.campo + i.problema).join("|");
    expect(campos).toContain("redundant");
    expect(campos).toContain("fora da paleta da proposta");
  });
});

describe("perceptualIssues — curadoria OKLCH", () => {
  it("flaga cores saturadas competindo e neutro falso (o V13)", async () => {
    const { perceptualIssues } = await import("./color-kit");
    const v13 = perceptualIssues({
      primaria: "#00b2a9", secundaria: "#06776a", destaque: "#ff5722",
      fundo_claro: "#ffffff", fundo_escuro: "#4caf50", texto: "#000000",
    });
    expect(v13.some((i) => i.includes("competem"))).toBe(true);
    expect(v13.some((i) => i.includes("cromático demais"))).toBe(true);
  });
  it("aprova paletas intencionais de perfis distintos", async () => {
    const { perceptualIssues } = await import("./color-kit");
    // luxo discreto: neutros ricos, saturação baixa, amplitude ampla
    expect(perceptualIssues({
      primaria: "#262927", secundaria: "#454d46", destaque: "#b5aa96",
      fundo_claro: "#faf7f1", fundo_escuro: "#262927", texto: "#262927",
    })).toEqual([]);
    // monocromática teal: um matiz em luminosidades variadas
    expect(perceptualIssues({
      primaria: "#0e5a5a", fundo_claro: "#f0f4f2", fundo_escuro: "#0b2f2e",
      texto: "#14201f",
    })).toEqual([]);
    // comercial expressiva: contraste de matiz deliberado não compete
    expect(perceptualIssues({
      primaria: "#23213d", destaque: "#e4ea59",
      fundo_claro: "#f5f4ed", fundo_escuro: "#23213d", texto: "#23213d",
    })).toEqual([]);
  });
  it("flaga texto cromático e falta de profundidade", async () => {
    const { perceptualIssues } = await import("./color-kit");
    expect(perceptualIssues({
      primaria: "#112233", fundo_claro: "#f5f5f5", fundo_escuro: "#1c1c1c",
      texto: "#ff5722",
    }).some((i) => i.includes("texto"))).toBe(true);
    expect(perceptualIssues({
      primaria: "#666666", secundaria: "#777777", fundo_claro: "#888888",
      fundo_escuro: "#555555", texto: "#777777",
    }).some((i) => i.includes("profundidade"))).toBe(true);
  });
});

describe("repairKitCores — referências estáveis por papel", () => {
  it("combo citando PAPEL resolve p/ o HEX da paleta", async () => {
    const { repairKitCores } = await import("./color-kit");
    const { cores } = repairKitCores({
      propostas: [{
        cores: { primaria: "#0e5a5a", fundo_claro: "#f5efe4", fundo_escuro: "#1c2a28", texto: "#1c2a28" },
        combinacoes: [{ fundo: "fundo_escuro", titulos: "fundo_claro", textos: "#f5efe4", destaque: "primaria" }],
      }],
    });
    const co = ((cores.propostas as Record<string, unknown>[])[0]
      .combinacoes as Record<string, unknown>[])[0];
    expect(co.fundo).toBe("#1c2a28");
    expect(co.destaque).toBe("#0e5a5a");
  });
  it("proposta esparsa (3 cores, papéis null) passa pela validação", async () => {
    const { validateBrandKit } = await import("./brandkit-prompts");
    const kit = {
      schema_v: "v4",
      cores: {
        propostas: [
          { cores: { primaria: "#0e5a5a", secundaria: null, destaque: null,
              fundo_claro: "#f5efe4", fundo_escuro: "#0e3a38", texto: "#20302e" },
            combinacoes: [{ fundo: "fundo_escuro", titulos: "fundo_claro", textos: "#f5efe4" }] },
          { cores: { primaria: "#7a1f2b", fundo_claro: "#faf7f0", fundo_escuro: "#241b1e", texto: "#2e2225" } },
        ],
        recomendada: 0,
      },
      combinacoes: [{ contexto: "clara", fundo: "#f5efe4", titulos: "#0e5a5a", textos: "#20302e" }],
      direcao_arte: { fazer: ["x"] },
      fontes: { titulo: "Lora", texto: "Inter" },
    };
    const issues = validateBrandKit(JSON.parse(JSON.stringify(kit)))
      .filter((i) => i.campo.startsWith("cores"));
    expect(issues.filter((i) => i.sev === "critico")).toEqual([]);
  });
});

describe("buildPalette — builder OKLCH (intenção → HEX)", () => {
  const hexc = (h: string) => h as `#${string}`;
  it("âncora teal do Dumare → fundo escuro escuro DE FATO, sem Flat-UI", async () => {
    const { buildPalette } = await import("./color-builder");
    const { oklch } = await import("./color-kit");
    const { cores, auxiliares } = buildPalette({
      ancora: "#00b2a9", estrategia: "analoga", intensidade: "media",
    });
    // fundo_escuro é escuro de verdade e da família teal — nunca #4CAF50
    const fe = oklch(cores.fundo_escuro);
    expect(fe[0]).toBeLessThan(0.35);
    expect(fe[2]).toBeGreaterThan(160); expect(fe[2]).toBeLessThan(230); // matiz teal
    expect(cores.fundo_escuro).not.toBe("#4caf50");
    // fundo_claro claro, texto escuro contrastante
    expect(oklch(cores.fundo_claro)[0]).toBeGreaterThan(0.9);
    expect(oklch(cores.texto)[0]).toBeLessThan(0.35);
    // primária preserva o MATIZ da âncora (~195°), não o amadorismo
    const ph = oklch(cores.primaria)[2];
    expect(ph).toBeGreaterThan(180); expect(ph).toBeLessThan(210);
    // nada de cores canônicas de biblioteca de UI
    const all = [...Object.values(cores), ...auxiliares].map(hexc);
    for (const flat of ["#4caf50", "#ff5722", "#ff6347", "#1abc9c", "#2196f3", "#ff8c00", "#6b8e23"]) {
      expect(all).not.toContain(flat);
    }
  });
  it("materializeProposal: modelo entrega intenção, cores nascem construídas", async () => {
    const { materializeProposal } = await import("./color-builder");
    const { perceptualIssues } = await import("./color-kit");
    const { proposta, construida } = materializeProposal({
      nome: "Sofisticação Introspectiva", conceito: "teal profundo × contraste quente",
      ancora: "#27b9a7", acento: null, estrategia: "profunda", intensidade: "contida",
      combinacoes: [{ fundo: "fundo_escuro", titulos: "fundo_claro", textos: "fundo_claro", destaque: null }],
    });
    expect(construida).toBe(true);
    const pal = (proposta.cores ?? {}) as Record<string, string>;
    expect(pal.primaria).toMatch(/^#[0-9a-f]{6}$/);
    expect(pal.destaque).toBeUndefined(); // acento:null → sem acento
    // paleta construída não dispara achados perceptuais
    expect(perceptualIssues(pal)).toEqual([]);
  });
  it("sem âncora válida → não constrói (preserva proposta)", async () => {
    const { materializeProposal } = await import("./color-builder");
    const p = { nome: "x", cores: { primaria: "#112233" } };
    const { proposta, construida } = materializeProposal({ ...p });
    expect(construida).toBe(true); // ancora cai p/ cores.primaria
    const bad = materializeProposal({ nome: "y" });
    expect(bad.construida).toBe(false);
    expect(bad.proposta).toEqual({ nome: "y" });
  });
});

describe("buildPalette — identidade e dedup de eixos", () => {
  it("âncora >75° de todas as oficiais CROMÁTICAS → reancora na oficial", async () => {
    const { materializeProposal } = await import("./color-builder");
    const { oklch } = await import("./color-kit");
    const oficiais = ["#00b2a9", "#ffffff", "#000000"]; // V13 real: só teal é matiz
    const ok = materializeProposal({ nome: "fiel", ancora: "#00b2a9" }, oficiais);
    expect(ok.proposta.realinhada).toBeUndefined();
    // branco/preto acromáticos NÃO salvam uma âncora vermelha do realinhamento
    const vermelha = materializeProposal({ nome: "porto", ancora: "#f25454" }, oficiais);
    expect(vermelha.proposta.realinhada).toBeTruthy();
    // paleta reconstruída na família teal — nunca rosa
    const ph = oklch((vermelha.proposta.cores as Record<string, string>).primaria)[2];
    expect(ph).toBeGreaterThan(160); expect(ph).toBeLessThan(230);
    // sem oficiais cromáticas → liberdade total
    const livre = materializeProposal({ nome: "x", ancora: "#f25454" }, ["#ffffff", "#000000"]);
    expect(livre.proposta.realinhada).toBeUndefined();
  });
  it("acento e secundária no mesmo eixo → secundária desce p/ neutro", async () => {
    const { buildPalette } = await import("./color-builder");
    const { oklch } = await import("./color-kit");
    // complementar de teal(185°) ≈ 350°; acento laranja(40°)... 350×40 = 50 limite.
    // Use acento vermelho (350°) que colide com o complemento.
    const { cores } = buildPalette({ ancora: "#00b2a9", estrategia: "complementar", acento: "#d04040" });
    if (cores.secundaria && cores.destaque) {
      const d = Math.abs(oklch(cores.secundaria)[2] - oklch(cores.destaque)[2]);
      const dh = Math.min(d, 360 - d);
      expect(dh).toBeGreaterThanOrEqual(50); // sem eixos sobrepostos
    }
  });
  it("intenção fora do enum não quebra — normaliza com fallback", async () => {
    const { buildPalette } = await import("./color-builder");
    // o crash real do V14: intensidade "média" (acento) → SAT_L[undefined][0]
    expect(() => buildPalette({
      ancora: "#00b2a9", estrategia: "complementar",
      intensidade: "média" as never, neutro: "quente e areia" as never,
    })).not.toThrow();
    const { cores } = buildPalette({
      ancora: "#00b2a9", estrategia: "triádica inventada" as never,
      intensidade: "ALTA" as never, neutro: "frio e azulado" as never,
    });
    expect(cores.primaria).toMatch(/^#[0-9a-f]{6}$/);
    expect(cores.fundo_escuro).toMatch(/^#[0-9a-f]{6}$/);
  });
  it("referência Dumare: família na base, marfim no claro, acento terroso", async () => {
    const { buildPalette } = await import("./color-builder");
    const { oklch } = await import("./color-kit");
    const { cores, auxiliares } = buildPalette({
      ancora: "#00b2a9", estrategia: "complementar", intensidade: "media",
    });
    const aH = oklch("#00b2a9")[2];
    // secundária NUNCA é complementar desbotada (o malva #87667C) — fica na família
    const sDist = Math.min(Math.abs(oklch(cores.secundaria)[2] - aH), 360 - Math.abs(oklch(cores.secundaria)[2] - aH));
    expect(sDist).toBeLessThan(45);
    // fundo claro é marfim quente (matiz ~40-90°), não ciano gelo
    const fcH = oklch(cores.fundo_claro)[2];
    expect(fcH).toBeGreaterThan(30); expect(fcH).toBeLessThan(110);
    // destaque é complemento terroso (coral/areia ~0-60°), não neon
    const dH = oklch(cores.destaque)[2], dC = oklch(cores.destaque)[1];
    expect(Math.min(Math.abs(dH - aH), 360 - Math.abs(dH - aH))).toBeGreaterThan(120);
    expect(dC).toBeLessThan(0.16);
    // auxiliares = 1 tinta da família + 1 neutro (areia) — não duas
    // variações da família (era parte do excesso monocromático)
    expect(auxiliares.length).toBe(2);
    const auxHues = auxiliares.map((h) => oklch(h)[2]);
    const famAux = auxHues.filter((h) => Math.min(Math.abs(h - aH), 360 - Math.abs(h - aH)) < 45);
    expect(famAux.length).toBe(1);
  });
  it("acento na mesma família da âncora vira eixo de contraste (o #4D9B49 da V21)", async () => {
    const { buildPalette } = await import("./color-builder");
    const { oklch } = await import("./color-kit");
    const { cores } = buildPalette({
      ancora: "#1abc9c", acento: "#32CD32", // verde-limão a ~70° do teal
      estrategia: "profunda", intensidade: "vibrante", neutro: "cromatico",
    });
    const aH = oklch(cores.primaria)[2];
    const d = Math.abs(oklch(cores.destaque)[2] - aH);
    expect(Math.min(d, 360 - d)).toBeGreaterThanOrEqual(90);
  });
  it("modo preservacao mantém a cor oficial exata como primária", async () => {
    const { buildPalette } = await import("./color-builder");
    const { cores } = buildPalette({
      ancora: "#009f9d", estrategia: "analoga", intensidade: "vibrante",
      modo: "preservacao",
    });
    expect(cores.primaria).toBe("#009f9d");
  });
  it("modo rebranding libera âncora fora da identidade (sem realinhada)", async () => {
    const { materializeProposal } = await import("./color-builder");
    const { oklch } = await import("./color-kit");
    const { proposta } = materializeProposal(
      { ancora: "#c0392b", estrategia: "analoga", modo: "rebranding" },
      ["#00b2a9"],
    );
    expect(proposta.realinhada).toBeUndefined();
    const pH = oklch((proposta.cores as Record<string, string>).primaria)[2];
    // primária no matiz do vermelho pedido (~30°), longe do teal oficial (~190°)
    const dTeal = Math.abs(pH - oklch("#00b2a9")[2]);
    expect(Math.min(dTeal, 360 - dTeal)).toBeGreaterThan(75);
    expect(pH).toBeLessThan(80);
  });
  it("materializeProposal prende âncora próxima ao matiz oficial exato", async () => {
    const { materializeProposal } = await import("./color-builder");
    const { oklch } = await import("./color-kit");
    // âncora teal-esverdeada dentro da janela → snap p/ oficial exato
    const { proposta } = materializeProposal(
      { ancora: "#00ac88", estrategia: "analoga" }, ["#00b2a9"],
    );
    const pH = oklch((proposta.cores as Record<string, string>).primaria)[2];
    const oH = oklch("#00b2a9")[2];
    const d = Math.abs(pH - oH);
    expect(Math.min(d, 360 - d)).toBeLessThan(20);
  });
  it("neutros são sustentação: texto grafite, escuro carvão — não pântano", async () => {
    const { buildPalette } = await import("./color-builder");
    const { oklch } = await import("./color-kit");
    const { cores, auxiliares } = buildPalette({
      ancora: "#00b2a9", acento: "#32CD32", estrategia: "profunda",
      intensidade: "vibrante", neutro: "quente",
    });
    // texto = quase acromático (era #00261E verde-escuro na V21/V22)
    expect(oklch(cores.texto)[1]).toBeLessThan(0.03);
    // fundo escuro = carvão tonalizado, não verde saturado (#003227)
    expect(oklch(cores.fundo_escuro)[1]).toBeLessThan(0.07);
    expect(oklch(cores.fundo_escuro)[0]).toBeGreaterThan(0.24);
    // no máx. UMA tinta da família nos auxiliares
    const aH = oklch(cores.primaria)[2];
    const famAux = auxiliares.filter((h) => Math.min(Math.abs(oklch(h)[2] - aH), 360 - Math.abs(oklch(h)[2] - aH)) < 45);
    expect(famAux.length).toBeLessThanOrEqual(1);
  });
  it("proposalScore penaliza paleta all-green (V21) e premia eixo de acento", async () => {
    const { proposalScore } = await import("./color-kit");
    const allGreen = { cores: {
      primaria: "#00AC88", secundaria: "#567B70", destaque: "#4D9B49",
      fundo_claro: "#DDF0EA", fundo_escuro: "#003526", texto: "#00261E",
    }, estrategia: "analoga" };
    const comEixo = { cores: {
      primaria: "#33a88d", secundaria: "#007279", destaque: "#f1b872",
      fundo_claro: "#fbe7d7", fundo_escuro: "#003227", texto: "#0c241e",
    }, estrategia: "complementar" };
    expect(proposalScore(comEixo)).toBeGreaterThan(proposalScore(allGreen));
  });
});
