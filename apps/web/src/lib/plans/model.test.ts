import { describe, expect, it } from "vitest";
import { cardContentSchema, cardI18nSchema, contentFor, formatPlanPrice, marketingTextAllowed, parseCardI18n } from "./model";
import { previewPlanCards } from "./preview";

describe("cards de planos", () => {
  it("oferece três prévias válidas e destaca agente nos planos pagos", () => {
    expect(previewPlanCards).toHaveLength(3);
    for (const plan of previewPlanCards) {
      expect(cardContentSchema.safeParse(plan.content).success).toBe(true);
      expect(plan.content.features.some((item) => item.icon === "bot" && item.highlight)).toBe(true);
    }
  });
  it("mantém créditos fora do marketing sem bloquear cartão de crédito", () => {
    expect(marketingTextAllowed("150 créditos por mês")).toBe(false);
    expect(marketingTextAllowed("Créditos para imagens")).toBe(false);
    expect(marketingTextAllowed("Agente de IA ilimitado")).toBe(false);
    expect(marketingTextAllowed("Buscas ilimitadas")).toBe(false);
    expect(marketingTextAllowed("Sem cartão de crédito")).toBe(true);
    expect(marketingTextAllowed("Trabalhos ilimitados no portfólio")).toBe(true);
  });
  it("impede temas arbitrários, IDs repetidos e um card sem benefícios visíveis", () => {
    const content = structuredClone(previewPlanCards[2].content);
    expect(cardContentSchema.safeParse({ ...content, theme: "url(javascript:alert(1))" }).success).toBe(false);
    expect(cardContentSchema.safeParse({ ...content, features: [content.features[0], content.features[0]] }).success).toBe(false);
    expect(cardContentSchema.safeParse({ ...content, features: content.features.map((item) => ({ ...item, visible: false })) }).success).toBe(false);
  });
  it("resolve o conteúdo por idioma com fallback ao PT canônico", () => {
    const plan = previewPlanCards[0];
    const en = structuredClone(plan.content);
    en.badge = "MOST POPULAR";
    en.cta = "I want it";
    expect(contentFor(plan, "pt")).toBe(plan.content);
    expect(contentFor(plan, "en")).toBe(plan.content);
    const localized = { ...plan, i18n: { en } };
    expect(contentFor(localized, "en").cta).toBe("I want it");
    expect(contentFor(localized, "fr")).toBe(localized.content);
    expect(contentFor(localized, "es")).toBe(localized.content);
  });
  it("descarta card_i18n inválido e aceita o formato salvo no banco", () => {
    const en = structuredClone(previewPlanCards[0].content);
    expect(parseCardI18n({ en }).en?.cta).toBe(en.cta);
    expect(parseCardI18n({ xx: en })).toEqual({});
    expect(parseCardI18n(null)).toEqual({});
    expect(cardI18nSchema.safeParse({ en }).success).toBe(true);
    expect(cardI18nSchema.safeParse({ en: { ...en, cta: "" } }).success).toBe(false);
  });
  it("formata centavos sem alterar o valor", () => {
    expect(formatPlanPrice(2490)).toBe("24,90");
    expect(formatPlanPrice(4990)).toBe("49,90");
    expect(formatPlanPrice(0)).toBe("0");
    expect(formatPlanPrice(3900)).toBe("39");
    expect(formatPlanPrice(1195)).toBe("11,95");
  });
});
