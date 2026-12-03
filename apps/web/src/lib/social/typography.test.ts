import { describe, expect, it } from "vitest";

// Inteligência tipográfica do Brand Kit: catálogo curado, allowlist,
// digest do prompt, normalização de propostas e validador v4.
// Sem chamadas de API — só dados e funções puras.

describe("typography-catalog — integridade do catálogo", () => {
  it("cada família tem metadados completos e licença OFL", async () => {
    const { FONT_CATALOG } = await import("./typography-catalog");
    expect(FONT_CATALOG.length).toBeGreaterThanOrEqual(38);
    const ids = new Set<string>();
    for (const f of FONT_CATALOG) {
      expect(ids.has(f.id), `id duplicado ${f.id}`).toBe(false);
      ids.add(f.id);
      expect(f.nome.length).toBeGreaterThan(2);
      expect(f.classe.length).toBeGreaterThan(3);
      expect(f.personalidade.length).toBeGreaterThan(0);
      expect(f.pesos_familia.length).toBeGreaterThan(0);
      expect(f.pesos_editor.length).toBeGreaterThan(0);
      expect(f.cuidado.length).toBeGreaterThan(5);
      expect(f.licenca).toBe("OFL");
      // pesos do editor ⊆ pesos da família e ⊆ {400,700,800} (loader)
      for (const w of f.pesos_editor) {
        expect([400, 500, 600, 700, 800], `${f.nome} peso ${w} não carregável`).toContain(w);
        expect(f.pesos_familia, `${f.nome} não oferece ${w}`).toContain(w);
      }
    }
  });

  it("combina_com só referencia famílias do catálogo", async () => {
    const { FONT_CATALOG } = await import("./typography-catalog");
    const ids = new Set(FONT_CATALOG.map((f) => f.id));
    for (const f of FONT_CATALOG) {
      for (const parceira of f.combina_com) {
        expect(ids.has(parceira), `${f.id} → ${parceira} inexistente`).toBe(true);
        expect(parceira).not.toBe(f.id); // sem auto-par
      }
    }
  });

  it("ART_FONTS (allowlist do editor) == nomes do catálogo", async () => {
    const { ART_FONTS } = await import("./fonts-list");
    const { FONT_CATALOG } = await import("./typography-catalog");
    expect([...ART_FONTS].sort()).toEqual(FONT_CATALOG.map((f) => f.nome).sort());
  });

  it("fontSpec resolve por nome e por id", async () => {
    const { fontSpec } = await import("./typography-catalog");
    expect(fontSpec("Cormorant Garamond")?.id).toBe("cormorant-garamond");
    expect(fontSpec("bodoni-moda")?.nome).toBe("Bodoni Moda");
    expect(fontSpec("Comic Sans")).toBeNull();
  });

  it("digest contém cada família com pesos e harmonia", async () => {
    const { catalogDigest, FONT_CATALOG } = await import("./typography-catalog");
    const d = catalogDigest();
    for (const f of FONT_CATALOG) {
      expect(d, f.nome).toContain(f.nome);
    }
    expect(d).toContain("pesos editor");
    expect(d).toContain("harmoniza");
    expect(d.split("\n").length).toBe(FONT_CATALOG.length);
  });

  it("parseWeightRange extrai pesos de strings de proposta", async () => {
    const { parseWeightRange } = await import("./typography-catalog");
    expect(parseWeightRange("500-700")).toEqual([500, 700]);
    expect(parseWeightRange("400")).toEqual([400]);
    expect(parseWeightRange("400,600")).toEqual([400, 600]);
    expect(parseWeightRange("leve")).toEqual([]);
    expect(parseWeightRange(undefined)).toEqual([]);
  });
});

describe("normalizeKitFonts — derivação da proposta vigente", () => {
  const props = [
    { nome: "Editorial", titulo: "Cormorant Garamond", texto: "Manrope",
      pesos: { titulo: "500-700" }, hierarquia: "h1", justificativa: "j1" },
    { nome: "Única", titulo: "Fraunces", texto: null, sistema: { destaque: "d" } },
    { nome: "Moderna", titulo: "Outfit", texto: "DM Sans" },
  ];

  it("preenche campos legados a partir da recomendada", async () => {
    const { normalizeKitFonts } = await import("./typography-kit");
    const f = normalizeKitFonts({ propostas: props, recomendada: 1 });
    expect(f.titulo).toBe("Fraunces");
    expect(f.texto).toBe("Fraunces"); // texto:null → família única
    expect(f.selecionada).toBe(1);
    expect(f.sistema).toEqual({ destaque: "d" });
    expect(Array.isArray(f.historico)).toBe(true);
  });

  it("respeita selecionada válida e corrige inválida", async () => {
    const { normalizeKitFonts } = await import("./typography-kit");
    const a = normalizeKitFonts({ propostas: props, recomendada: 0, selecionada: 2 });
    expect(a.titulo).toBe("Outfit");
    const b = normalizeKitFonts({ propostas: props, selecionada: 9, recomendada: 0 });
    expect(b.selecionada).toBe(0);
    expect(b.titulo).toBe("Cormorant Garamond");
  });

  it("kit legado sem propostas passa intacto", async () => {
    const { normalizeKitFonts } = await import("./typography-kit");
    const f = normalizeKitFonts({ titulo: "Lora", texto: "Montserrat" });
    expect(f.titulo).toBe("Lora");
    expect(f.propostas).toBeUndefined();
  });
});

describe("brandkit-prompts v4 — prompt e schema", () => {
  it("v4 exige 3 propostas, sistema por função e aparencia_imagem", async () => {
    const { BRANDKIT_SYSTEM_V4 } = await import("./brandkit-prompts");
    expect(BRANDKIT_SYSTEM_V4).toContain('"schema_v": "v4"');
    expect(BRANDKIT_SYSTEM_V4).toContain('"propostas"');
    expect(BRANDKIT_SYSTEM_V4).toContain('"recomendada"');
    expect(BRANDKIT_SYSTEM_V4).toContain("titulo_secundario");
    expect(BRANDKIT_SYSTEM_V4).toContain("aparencia_imagem");
    expect(BRANDKIT_SYSTEM_V4).toContain("PERSONALIDADE TIPOGRÁFICA");
    expect(BRANDKIT_SYSTEM_V4).toContain("CATÁLOGO:");
    // catálogo real injetado — não só nomes
    expect(BRANDKIT_SYSTEM_V4).toContain("Cormorant Garamond");
    expect(BRANDKIT_SYSTEM_V4).toContain("harmoniza");
    // sem solução universal
    expect(BRANDKIT_SYSTEM_V4).toContain("solução universal");
  });

  it("TYPO_ALTS_SYSTEM devolve só o bloco de propostas", async () => {
    const { TYPO_ALTS_SYSTEM } = await import("./brandkit-prompts");
    expect(TYPO_ALTS_SYSTEM).toContain('"propostas"');
    expect(TYPO_ALTS_SYSTEM).toContain("CATÁLOGO:");
    expect(TYPO_ALTS_SYSTEM).not.toContain('"cores"');
  });
});

describe("validateBrandKit — regras tipográficas v4", () => {
  const kitV4 = {
    schema_v: "v4",
    cores: {
      primaria: "#005C60", secundaria: "#779C94", destaque: "#B96F51",
      fundo_claro: "#F5F0E7", fundo_escuro: "#222C2A", texto: "#222C2A",
    },
    fontes: {
      titulo: "Cormorant Garamond", texto: "Manrope", recomendada: 0,
      propostas: [
        { nome: "Editorial", titulo: "Cormorant Garamond", texto: "Manrope",
          pesos: { titulo: "500-700" }, sistema: { enfase: "itálico 400" } },
        { nome: "Autoral", titulo: "Fraunces", texto: null, pesos: { titulo: "400-700" } },
        { nome: "Moderna", titulo: "Outfit", texto: "DM Sans", pesos: { titulo: "700" } },
      ],
    },
    direcao_arte: { fazer: ["contraste refinado"], evitar: [] },
    combinacoes: [{ contexto: "clara", fundo: "#F5F0E7", titulos: "#005C60", textos: "#222C2A", destaque: "#B96F51" }],
  };

  it("kit v4 bem formado não gera issues tipográficas", async () => {
    const { validateBrandKit } = await import("./brandkit-prompts");
    const issues = validateBrandKit(JSON.parse(JSON.stringify(kitV4)));
    expect(issues.filter((i) => i.campo.startsWith("fontes"))).toEqual([]);
  });

  it("flaga família fora do catálogo e peso inexistente", async () => {
    const { validateBrandKit } = await import("./brandkit-prompts");
    const bad = JSON.parse(JSON.stringify(kitV4)) as Record<string, unknown>;
    const fontes = bad.fontes as Record<string, unknown>;
    const props = fontes.propostas as Record<string, unknown>[];
    props[0].titulo = "Comic Sans";
    props[1].pesos = { titulo: "900-950" }; // Fraunces vai até 900
    const issues = validateBrandKit(bad);
    const blob = issues.map((i) => i.campo + i.problema).join("|");
    expect(blob).toContain("fora do catálogo");
    expect(blob).toContain("peso");
  });

  it("flaga propostas duplicadas e título único em todas", async () => {
    const { validateBrandKit } = await import("./brandkit-prompts");
    const bad = JSON.parse(JSON.stringify(kitV4)) as Record<string, unknown>;
    const fontes = bad.fontes as Record<string, unknown>;
    fontes.propostas = [
      { nome: "a", titulo: "Inter", texto: "Lora" },
      { nome: "b", titulo: "Inter", texto: "Lora" },
      { nome: "c", titulo: "Inter", texto: "Lora" },
    ];
    const issues = validateBrandKit(bad);
    const blob = issues.map((i) => i.problema).join("|");
    expect(blob).toContain("duplicadas");
    expect(blob).toContain("mesma família de título");
  });

  it("flaga itálico pedido em proposta sem itálico disponível", async () => {
    const { validateBrandKit } = await import("./brandkit-prompts");
    const bad = JSON.parse(JSON.stringify(kitV4)) as Record<string, unknown>;
    const fontes = bad.fontes as Record<string, unknown>;
    (fontes.propostas as Record<string, unknown>[])[0] = {
      nome: "x", titulo: "Bebas Neue", texto: "Manrope",
      sistema: { enfase: "itálico no destaque" },
    };
    const issues = validateBrandKit(bad);
    expect(issues.some((i) => i.problema.includes("itálico"))).toBe(true);
  });

  it("recomendada fora do range é issue", async () => {
    const { validateBrandKit } = await import("./brandkit-prompts");
    const bad = JSON.parse(JSON.stringify(kitV4)) as Record<string, unknown>;
    (bad.fontes as Record<string, unknown>).recomendada = 7;
    const issues = validateBrandKit(bad);
    expect(issues.some((i) => i.campo === "fontes.recomendada")).toBe(true);
  });
});

describe("typography-kit — sistema por função (parse/format)", () => {
  it("parseia spec real do V9 (fam/peso/estilo/entrelinha/tracking/caixa)", async () => {
    const { parseSysSpec } = await import("./typography-kit");
    const s = parseSysSpec("Cormorant Garamond/700/normal/1.2/0.05/caixa");
    expect(s).toEqual({
      familia: "Cormorant Garamond", peso: "700", estilo: "normal",
      entrelinha: "1.2", tracking: "0.05", caixa: "caixa",
    });
  });

  it("tolera 'italic' e campos faltando; round-trip via format", async () => {
    const { parseSysSpec, formatSysSpec } = await import("./typography-kit");
    const s = parseSysSpec("Manrope/400/italic/1.5");
    expect(s?.estilo).toBe("itálico");
    expect(s?.tracking).toBe("0");
    expect(s?.caixa).toBe("normal");
    expect(formatSysSpec(s!)).toBe("Manrope/400/itálico/1.5/0/normal");
    expect(parseSysSpec("texto solto sem barras")).toBeNull();
  });

  it("normaliza entrelinha em px/% p/ fator (o '30' que esticava o specimen)", async () => {
    const { parseSysSpec } = await import("./typography-kit");
    // caso real do kit: modelo gravou "30" (px) no lugar de fator —
    // virava line-height ~350px e o preview esticava gigante.
    expect(parseFloat(parseSysSpec("Lora/400/normal/30/0")!.entrelinha)).toBeCloseTo(1.88, 1);
    expect(parseFloat(parseSysSpec("Lora/400/normal/150/0")!.entrelinha)).toBe(1.5);
    expect(parseFloat(parseSysSpec("Lora/400/normal/1.45/0")!.entrelinha)).toBe(1.45);
    // tracking |v|>1 = px/arbitrário → em, clampado
    const t = parseFloat(parseSysSpec("Lora/400/normal/1.4/5")!.tracking);
    expect(t).toBeGreaterThan(0); expect(t).toBeLessThanOrEqual(0.3);
  });
});

describe("typography-kit — contraste dos previews (bestInk/bestAccent)", () => {
  it("fundo claro → tinta escura; fundo escuro → tinta clara", async () => {
    const { bestInk, contrastRatio } = await import("./typography-kit");
    const inkC = bestInk("#f6f2ea", ["#212121"]);
    const inkE = bestInk("#10312e", ["#212121"]);
    expect(contrastRatio("#f6f2ea", inkC)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#10312e", inkE)).toBeGreaterThanOrEqual(4.5);
    expect(inkE).not.toBe("#212121"); // paleta ilegível → neutro claro
  });

  it("prefere cor da paleta quando ela já é legível", async () => {
    const { bestInk } = await import("./typography-kit");
    expect(bestInk("#f6f2ea", ["#212121", "#06776a"])).toBe("#212121");
  });

  it("acento escolhe a cor da paleta mais legível sobre o fundo", async () => {
    const { bestAccent, contrastRatio } = await import("./typography-kit");
    const a = bestAccent("#10312e", ["#06776a", "#f2a65a"]);
    expect(contrastRatio("#10312e", a)).toBeGreaterThanOrEqual(
      contrastRatio("#10312e", "#06776a"));
  });
});

describe("typography-kit — textos demonstrativos por nicho", () => {
  it("gastronomia/praia → textos de mesa/mar", async () => {
    const { demoTexts } = await import("./typography-kit");
    const d = demoTexts("Quiosque Dumare restaurante frutos do mar praia");
    expect(d.cta).not.toBe("Saiba mais");
    expect(d.display.length).toBeGreaterThan(10);
  });
  it("nicho desconhecido → fallback neutro", async () => {
    const { demoTexts } = await import("./typography-kit");
    expect(demoTexts("xyz 123").cta).toBe("Saiba mais");
  });
});

describe("typoDigestForAD — identidade tipográfica para o diretor de arte", () => {
  const fontes = {
    propostas: [
      { titulo: "Cormorant Garamond", texto: "Plus Jakarta Sans",
        pesos: { titulo: "500", texto: "400" },
        sistema: { destaque: "Cormorant Garamond/500/normal/0.9em", cta: "Plus Jakarta Sans/500/caixa normal" },
        aparencia_imagem: "serifa de contraste alto sobre sans humanista",
        justificativa: "razão específica da marca" },
      { titulo: "Outfit", texto: null },
    ],
    recomendada: 0, selecionada: 0,
    personalidade: "editorial sensorial",
  };

  it("carrega famílias, pesos, sistema e aparência — não só nomes", async () => {
    const { typoDigestForAD } = await import("./typography-kit");
    const d = typoDigestForAD(fontes);
    expect(d).toContain("Cormorant Garamond");
    expect(d).toContain("Plus Jakarta Sans");
    expect(d).toContain("500");
    expect(d).toContain("cta=");
    expect(d).toContain("serifa de contraste alto");
    expect(d).toContain("editorial sensorial");
    expect(d).toContain("não substituir");
  });

  it("família única e fallback de campos legados", async () => {
    const { typoDigestForAD } = await import("./typography-kit");
    const unico = typoDigestForAD({ propostas: [{ titulo: "Fraunces", texto: null }], selecionada: 0 });
    expect(unico).toContain("família única");
    const legado = typoDigestForAD({ titulo: "Lora", texto: "Inter" });
    expect(legado).toContain("Lora");
    expect(legado).toContain("Inter");
    expect(typoDigestForAD({})).toBe("");
    expect(typoDigestForAD(null as never)).toBe("");
  });

  it("familyVisualDesc descreve família do catálogo e cai pro nome fora dele", async () => {
    const { familyVisualDesc } = await import("./typography-kit");
    const d = familyVisualDesc("Cormorant Garamond");
    expect(d).toContain("contraste");
    expect(d).toContain("x-altura");
    expect(familyVisualDesc("Fonte Inexistente")).toBe("Fonte Inexistente");
  });
});

describe("validateBrandKit — justificativa tipográfica", () => {
  const kitBase = () => JSON.parse(JSON.stringify({
    schema_v: "v4",
    combinacoes: [{ contexto: "clara", fundo: "#ffffff", titulos: "#111111", textos: "#333333", destaque: "#06776a" }],
    direcao_arte: { fazer: ["x"] },
    fontes: {
      titulo: "Cormorant Garamond", texto: "Manrope",
      propostas: [
        { titulo: "Cormorant Garamond", texto: "Manrope",
          justificativa: "contraste alto da serifa sustenta o sensorial do cardápio de praia",
          pesos: { titulo: "500", texto: "400" } },
        { titulo: "Outfit", texto: "DM Sans",
          justificativa: "genérica", pesos: {} },
        { titulo: "Fraunces", texto: null, justificativa: "x".repeat(60) },
      ],
      recomendada: 0,
    },
  }));

  it("flaga justificativa genérica e aprova a específica", async () => {
    const { validateBrandKit } = await import("./brandkit-prompts");
    const issues = validateBrandKit(kitBase());
    const just = issues.filter((i) => i.campo.includes("justificativa"));
    expect(just.map((i) => i.campo)).toEqual(["fontes.propostas[1].justificativa"]);
  });
});

describe("copyElementos — estrutura semântica flexível de copy", () => {
  it("elementos explícitos prevalecem e são normalizados", async () => {
    const { copyElementos } = await import("./copy-elementos");
    const els = copyElementos({
      elementos: [
        { id: "preco", funcao: "preco", texto: "R$ 29", prioridade: 2 },
        { id: "hook", funcao: "gancho", texto: "Sabor de casa", prioridade: 1, tratamento: "display" },
        { funcao: "invalida", texto: "x" },
        { funcao: "apoio", texto: "   " },
      ],
      title: "ignorado",
    });
    // função inválida → normalizada p/ "apoio"; texto vazio → descartado
    expect(els.map((e) => e.id)).toEqual(["hook", "preco", "apoio_2"]);
    expect(els[0].tratamento).toBe("display");
    expect(els[1].prioridade).toBe(2);
    expect(els[2].funcao).toBe("apoio");
  });

  it("deriva de campos legados quando elementos ausentes — sem inventar", async () => {
    const { copyElementos } = await import("./copy-elementos");
    const els = copyElementos({ title: "Frase única", body: "", cta: null });
    expect(els).toHaveLength(1);
    expect(els[0]).toMatchObject({ id: "titulo", funcao: "gancho", prioridade: 1 });
    expect(copyElementos({})).toEqual([]);
    expect(copyElementos(null)).toEqual([]);
  });
});

describe("rastreabilidade — proposta selecionada muda o digest do AD", () => {
  const kit = (selecionada: number) => ({
    propostas: [
      { titulo: "Cormorant Garamond", texto: "Plus Jakarta Sans", pesos: { titulo: "500" } },
      { titulo: "Outfit", texto: "DM Sans", pesos: { titulo: "600" } },
    ],
    selecionada, recomendada: 0,
  });

  it("trocar selecionada altera as famílias no payload do diretor de arte", async () => {
    const { typoDigestForAD } = await import("./typography-kit");
    const d0 = typoDigestForAD(kit(0));
    const d1 = typoDigestForAD(kit(1));
    expect(d0).toContain("Cormorant Garamond");
    expect(d0).not.toContain("títulos: Outfit");
    expect(d1).toContain("títulos: Outfit");
    expect(d1).not.toContain("Cormorant");
    expect(d1).toContain("600");
  });
});
