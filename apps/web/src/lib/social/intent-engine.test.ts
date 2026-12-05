import { describe, expect, it } from "vitest";
import {
  INTENT_SYSTEM, intentTechBlock, intentUserPrompt, parseIntentResponse,
} from "./intent-engine";

describe("parseIntentResponse — saída da inteligência criativa", () => {
  it("aceita JSON direto com todos os campos", () => {
    const r = parseIntentResponse(JSON.stringify({
      image_prompt: "Peça institucional: mesa rústica à beira-mar...",
      visible_text: ["O mar à mesa.", "Quiosque Dumare"],
      caption: "Venha viver essa experiência...",
      hashtags: ["#gastronomia", "#praiadojuliao"],
      objetivo: "desejo de visita",
      conceito: "mar gastronômico",
      racional: "conexão sensorial",
    }));
    expect(r?.image_prompt).toMatch(/mesa rústica/);
    expect(r?.visible_text).toEqual(["O mar à mesa.", "Quiosque Dumare"]);
    expect(r?.caption).toMatch(/experiência/);
    expect(r?.hashtags).toHaveLength(2);
    expect(r?.objetivo).toBe("desejo de visita");
  });

  it("aceita resposta aninhada e objeto já parseado", () => {
    const o = parseIntentResponse({ resposta: { image_prompt: "direção", visible_text: ["t"], caption: "c", hashtags: "#a #b" } });
    expect(o?.image_prompt).toBe("direção");
    expect(o?.hashtags).toEqual(["#a", "#b"]);
  });

  it("aceita JSON dentro de markdown fence", () => {
    const r = parseIntentResponse('```json\n{"image_prompt":"x","visible_text":[],"caption":""}\n```');
    expect(r?.image_prompt).toBe("x");
  });

  it("rejeita resposta sem image_prompt", () => {
    expect(parseIntentResponse('{"caption":"só legenda"}')).toBeNull();
    expect(parseIntentResponse("texto solto sem json")).toBeNull();
    expect(parseIntentResponse(null)).toBeNull();
  });
});

describe("intentUserPrompt — contexto selecionado, não dump", () => {
  const ctx = {
    marca: "Quiosque Dumare", categoria: "Quiosque de praia",
    pedido: "crie um post institucional",
    negocio_verificado: "endereço: Praia do Julião",
    negocio_inferido: "nicho=gastronomia litorânea",
    tipografia: "Cormorant Garamond — display", paleta: "#0E6E6B — turquesa",
    referencias: ["REF1: foto real — ambiente"],
    memoria: "tema usado: pôr do sol",
    formato: "portrait", comTextos: true,
  };
  it("inclui marca, pedido, identidade e rotula fatos × inferências", () => {
    const u = intentUserPrompt(ctx);
    expect(u).toContain("Quiosque Dumare");
    expect(u).toContain("post institucional");
    expect(u).toContain("verificado");
    expect(u).toContain("inferido");
    expect(u).toContain("Cormorant");
    expect(u).toContain("REF1");
    expect(u).toContain("não repita");
  });
  it("arte sem texto quando comTextos=false", () => {
    expect(intentUserPrompt({ ...ctx, comTextos: false })).toContain("NÃO deve conter texto");
  });
  it("sem referências informa criação do zero", () => {
    expect(intentUserPrompt({ ...ctx, referencias: [] })).toContain("cria a cena do zero");
  });
});

describe("intentTechBlock — só instruções técnicas essenciais", () => {
  it("canvas + papel das refs + guarda de texto/logo", () => {
    const b = intentTechBlock({
      aspect: "1080×1350 px, proporção 4:5 vertical",
      comTextos: true, logo: true,
      papeis: ["especime_tipografico", "ig", "ig", "design"],
      igCount: 2, designCount: 1,
    });
    expect(b).toContain("CANVAS:");
    expect(b).toContain("espécime tipográfico");
    expect(b).toContain("fotografias reais");
    expect(b).toContain("guias artísticos");
    expect(b).toContain("logotipo");
    expect(b).toContain("mockup");
  });
  it("sem texto e sem logo omite as linhas correspondentes", () => {
    const b = intentTechBlock({ aspect: "1:1", comTextos: false, logo: false, papeis: [], igCount: 0, designCount: 0 });
    expect(b).toContain("NÃO contém texto");
    expect(b).not.toContain("logotipo");
  });
});

describe("INTENT_SYSTEM — princípios da comunicação criativa", () => {
  it("proíbe microgerenciamento e exige intenção", () => {
    expect(INTENT_SYSTEM).toContain("INTENÇÃO, NÃO MICROGERENCIAMENTO");
    expect(INTENT_SYSTEM).toContain("coordenadas");
    expect(INTENT_SYSTEM).toContain("image_prompt");
    expect(INTENT_SYSTEM).toContain("visible_text");
    expect(INTENT_SYSTEM).toContain("caption");
  });
  it("não é template: proíbe fórmulas e estereótipos de nicho", () => {
    expect(INTENT_SYSTEM).toContain("estereótipos");
    expect(INTENT_SYSTEM).toContain("clichês");
  });
});
