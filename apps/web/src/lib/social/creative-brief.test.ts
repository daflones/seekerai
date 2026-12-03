import { describe, expect, it } from "vitest";

import { compileImagePrompt, parseCreativeBrief } from "./creative-brief";

describe("creative-brief", () => {
  const brief = {
    conceito: "A maré servida como experiência de restaurante",
    mensagem: "o público sente o frescor antes de ler o preço",
    linguagem: "editorial premium",
    composicao: "banda gráfica em verde-mar na base ancora o CTA; foto ocupa 70% superior",
    ponto_focal: "prato no terço direito",
    hierarquia: "prato → título → faixa/CTA",
    plano_grafico: "banda em #00737e ocupando o quarto inferior",
    elementos_graficos: "nenhum",
    tipografia: "título Cormorant 500 regular 64px; CTA Manrope 400 na faixa",
    cores: "faixa #00737e; título #172d43 sobre zona clara",
    fotografia: "macro 85mm, luz lateral quente",
    referencias: "REF1 define o prato; IG2 orienta a luz",
    assinatura: "nome da marca em lockup pequeno na faixa",
    cta: "faixa",
    textos: [
      { papel: "titulo", texto: "O mar à mesa.", tratamento: "Cormorant 500" },
      { papel: "cta", texto: "Peça o seu", tratamento: "Manrope 400 na faixa" },
    ],
    negativos: "pessoas; texto curvado",
  };

  it("parseia o brief aninhado em creative_brief", () => {
    const parsed = parseCreativeBrief({ creative_brief: brief, conceitos: [] });
    expect(parsed?.conceito).toContain("maré");
    expect(parsed?.textos).toHaveLength(2);
    expect(parsed?.cta).toBe("faixa");
  });

  it("aceita campos no topo do objeto", () => {
    expect(parseCreativeBrief(brief)?.ponto_focal).toContain("terço");
  });

  it("rejeita objeto sem conteúdo", () => {
    expect(parseCreativeBrief({ foo: "bar" })).toBeNull();
    expect(parseCreativeBrief(null)).toBeNull();
  });

  it("compila nas nove seções com textos exatos", () => {
    const out = compileImagePrompt(brief, { marca: "Quiosque Dumare", canvas: "1080×1080 (1:1)" });
    expect(out).toContain("Peça publicitária 1080×1080 (1:1) para Quiosque Dumare");
    expect(out).toContain('Título: "O mar à mesa."');
    expect(out).toContain('CTA: "Peça o seu"');
    expect(out).toContain("CTA: tratamento faixa");
    expect(out).toContain("Não pode conter: pessoas; texto curvado");
    // ordem: conceito antes de textos, restrições por último
    expect(out.indexOf("CONCEITO")).toBeLessThan(out.indexOf("TEXTOS EXATOS"));
    expect(out.indexOf("RESTRIÇÕES")).toBeGreaterThan(out.indexOf("TEXTOS EXATOS"));
  });

  it("omite elementos 'nenhum' e trata CTA ausente", () => {
    const b = { ...brief, cta: "ausente", elementos_graficos: "nenhum",
      textos: [{ papel: "titulo", texto: "Só uma frase." }] };
    const out = compileImagePrompt(b, { marca: "Marca", canvas: "1080×1350" });
    expect(out).toContain("Sem CTA — a peça é institucional/editorial.");
    expect(out).not.toContain("Elementos:");
    expect(out).not.toContain("tratamento ausente");
  });

  it("modo sem texto publicitário", () => {
    const out = compileImagePrompt(brief, { marca: "M", canvas: "1:1", comTextos: false });
    expect(out).toContain("A arte NÃO contém texto publicitário.");
    expect(out).not.toContain("TEXTOS EXATOS");
  });
});
