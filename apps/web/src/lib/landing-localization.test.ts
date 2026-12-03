import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { SiteConfig } from "./sites";
import { DONA_FULO_SLUG, landingFeatureHref, PREVIEW_LANGS, previewLang } from "./landing-feature-preview";
import { landingPosts, landingPostSrc } from "./landing-posts";
import { localizeDonaFuloPreview } from "./i18n/dona-fulo-preview";
import { siteItemLabel, siteLocale, siteStrings } from "@/components/site/site-i18n";

const original: SiteConfig = {
  tipo: "beleza", nome: "Dona Fulô | BH", marca: "Dona Fulô | BH", lang: "pt", pais: "BR",
  contato: { telefone: "+55 31 2516-8973", endereco: "Belo Horizonte · MG", instagram: "https://instagram.com/restaurantedonafulo" },
  fotos: { hero: "https://example.test/real-photo.jpg", galeria: ["https://example.test/gallery.jpg"] },
  servicos: [{ nome: "Entradas", descricao: "Finalize sua refeição com nossas irresistíveis sobremesas.", preco: 35, duracaoMin: null }],
  horarios: { "0": [["12:00", "16:00"]] }, horariosLabel: [["Segunda-feira", "17:00–23:00"]],
  avaliacoes: { nota: 4.8, total: 2343, fonte: "Google", itens: [{ autor: "Autor original", nota: 5, texto: "Texto novo ainda não traduzido", quando: "2 meses atrás" }] },
  booking: { slotMin: 30, diasFuturos: 14, antecedenciaMin: 30 },
};

describe("localized landing examples", () => {
  it("ships all 18 real image assets referenced by the six languages", () => {
    const paths = new Set<string>();
    for (const lang of PREVIEW_LANGS) for (const post of landingPosts) {
      const url = landingPostSrc(lang, post.file);
      const file = readFileSync(path.join(process.cwd(), "public", url));
      expect(file.toString("ascii", 0, 4)).toBe("RIFF");
      expect(file.toString("ascii", 8, 12)).toBe("WEBP");
      expect(file.length).toBeGreaterThan(8000);
      paths.add(url);
    }
    expect(paths.size).toBe(18);
  });

  it("accepts only supported preview languages and scopes translated URLs to Dona Fulô", () => {
    expect(previewLang("xx")).toBeNull();
    expect(previewLang(["fr"])).toBeNull();
    for (const lang of PREVIEW_LANGS) {
      expect(previewLang(lang)).toBe(lang);
      expect(landingFeatureHref(DONA_FULO_SLUG, lang)).toBe(`/site/${DONA_FULO_SLUG}?preview_lang=${lang}`);
      expect(landingFeatureHref("outro-site", lang)).toBe("/site/outro-site");
    }
  });

  it("translates content without changing the original business, media, contact or figures", () => {
    const before = JSON.stringify(original);
    for (const lang of PREVIEW_LANGS.filter(l => l !== "pt")) {
      const localized = localizeDonaFuloPreview(original, lang);
      expect(localized.lang).toBe(lang);
      expect(localized.servicos[0].nome).not.toBe("Entradas");
      expect(localized.contato).toEqual(original.contato);
      expect(localized.fotos).toEqual(original.fotos);
      expect(localized.horarios).toEqual(original.horarios);
      expect(localized.servicos[0].preco).toBe(35);
      expect(localized.avaliacoes?.total).toBe(2343);
      expect(localized.avaliacoes?.itens?.[0].autor).toBe("Autor original");
      expect(localized.avaliacoes?.itens?.[0].texto).toBe("Texto novo ainda não traduzido");
    }
    expect(JSON.stringify(original)).toBe(before);
    expect(localizeDonaFuloPreview(original, "pt")).toBe(original);
    expect(localizeDonaFuloPreview(original, "en").horariosLabel).toEqual([["Monday", "17:00–23:00"]]);
    expect(localizeDonaFuloPreview(original, "en").avaliacoes?.itens?.[0].quando).toBe("2 months ago");
  });

  it("provides native French, German and Italian UI instead of falling back to English", () => {
    expect(siteStrings("fr").navDuvidas).toBe("Questions");
    expect(siteStrings("de").navDuvidas).toBe("Fragen");
    expect(siteStrings("it").navDuvidas).toBe("Domande");
    expect(siteItemLabel(2, "fr")).toBe("éléments");
    expect(siteLocale("de")).toBe("de-DE");
    expect(siteLocale("it")).toBe("it-IT");
  });
});
