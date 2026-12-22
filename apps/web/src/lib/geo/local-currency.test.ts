import { describe, expect, it } from "vitest";
import { currencySymbol, defaultTicket, formatLocal, localCurrency, ticketLimits } from "./local-currency";
import { countryOfCity, placeQuery } from "./search-place";
import { countryList } from "./countries";
import { landingExamplesFor } from "../i18n/landing-examples";
import { privacyDocs, termsDocs } from "../i18n/legal-docs";
import type { Lang } from "../i18n/shared";

const LANGS: Lang[] = ["pt", "en", "es", "fr", "de", "it"];

describe("moeda do país pesquisado", () => {
  it("usa a moeda do lugar, não só as quatro do checkout", () => {
    expect(["BR", "GB", "US", "PT", "CA", "MX", "JP", "CH"].map(localCurrency))
      .toEqual(["BRL", "GBP", "USD", "EUR", "CAD", "MXN", "JPY", "CHF"]);
  });
  it("formata com o símbolo certo", () => {
    expect(formatLocal(100, "GBP", "en")).toBe("£100");
    expect(formatLocal(700, "BRL", "pt")).toMatch(/^R\$\s700$/);
    expect(currencySymbol("GBP", "pt")).toBe("£");
  });
  it("todo país da busca tem sugestão válida dentro dos limites", () => {
    for (const { code } of countryList("en")) {
      const cur = localCurrency(code);
      const { min, max } = ticketLimits(cur);
      expect(defaultTicket(cur), code).toBeGreaterThanOrEqual(min);
      expect(max, code).toBeGreaterThan(defaultTicket(cur));
      expect(() => formatLocal(1, cur, "en")).not.toThrow();
    }
  });
});

describe("país da cidade digitada", () => {
  it.each([["Manchester", "GB"], ["manchester, uk", "GB"], ["Manchester, NH", "US"], ["New York, NY", "US"],
    ["München", "DE"], ["Lisboa", "PT"], ["Roma", "IT"], ["Paris", "FR"], ["Toronto", "CA"], ["Camden, London", "GB"],
    ["São Paulo", "BR"], ["Xyzabc", null], ["", null]])("%s → %s", async (text, code) => {
    expect(await countryOfCity(text)).toBe(code);
  });
  it("monta a consulta na língua do país", () => {
    expect(placeQuery("Barbearias", "GB", "Manchester")).toBe("Barbershops in Manchester, United Kingdom");
    expect(placeQuery("Barbearias", "BR", "Recife")).toBe("Barbearias em Recife, Brasil");
  });
});

describe("textos por idioma", () => {
  it("exemplos da landing usam a moeda do visitante", () => {
    expect(landingExamplesFor("pt", "BR").agreement).toMatch(/R\$\s1\.490/);
    expect(landingExamplesFor("en", "GB").agreement).toContain("£200");
    for (const lang of LANGS) for (const region of ["GB", "US", "FR", "BR"]) {
      const l = landingExamplesFor(lang, region);
      expect(l.closingMessage + l.agreement).not.toContain("{price}");
      if (region !== "BR") expect(l.closingMessage + l.agreement).not.toContain("R$");
    }
  });
  it("termos e privacidade têm as mesmas seções em todos os idiomas", () => {
    for (const docs of [termsDocs, privacyDocs]) for (const lang of LANGS) {
      expect(docs[lang].sections).toHaveLength(docs.pt.sections.length);
      if (lang !== "pt") expect(docs[lang].intro).not.toBe(docs.pt.intro);
    }
  });
});
