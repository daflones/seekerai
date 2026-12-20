import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SearchConsole } from "./search-console";
import { SearchPageHeading } from "./search-ui-parts";
import { getSeekStageMessages } from "./seek/seek-stage-messages";
import { getMessages } from "@/lib/i18n/messages";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

describe("search presentation", () => {
  it("renders the globe stage with service, niche, city and submit controls", () => {
    for (const lang of ["pt", "en", "es", "fr", "de", "it"] as const) {
      const t = getMessages(lang).seek;
      const st = getSeekStageMessages(lang);
      const markup = renderToStaticMarkup(<SearchConsole services={[
        { slug: "sites", nome: "Sites", categoria: "Digital" },
        { slug: "trafego", nome: "Tráfego", categoria: "Marketing" },
      ]} canSearch subscribed leadTarget={30} loc={{ lang, region: "BR", currency: "brl", isBrazil: true }} t={t} />);
      const html = markup.replaceAll("&#x27;", "'").replaceAll("&amp;", "&");
      expect(html).toContain('class="seek-stage is-config"');
      expect(html).toContain('<canvas class="seek-globe"');
      expect(html).toContain(`aria-label="${t.fServiceAria}"`);
      expect(html).toContain(`aria-label="${t.fNicheAria}"`);
      expect(html).toContain('role="combobox"');
      expect(html).toContain(st.soon);
      expect(html).toContain("30 " + st.perSearch);
      expect(html).toContain('type="submit"');
      expect(html).toContain('data-onboarding="busca"');
      // Onde: escolher entre Brasil e outro país.
      expect(html).toContain('role="radiogroup"');
      expect(html).toContain(st.inBrazil);
      expect(html).toContain(st.abroad);
    }
  });
  it("starts outside Brazil with the visitor's country for foreign locales", () => {
    const st = getSeekStageMessages("en");
    const html = renderToStaticMarkup(<SearchConsole services={[{ slug: "sites", nome: "Sites", categoria: "Digital" }]}
      canSearch subscribed loc={{ lang: "en", region: "US", currency: "usd", isBrazil: false }} t={getMessages("en").seek} />);
    expect(html).toMatch(/role="radio" aria-checked="true"[^>]*>.*?Outside Brazil/);
    expect(html).toContain(`placeholder="${st.countryPh}"`);
    expect(html).toContain('value="United States"');
  });
  it("retains a single page heading and the search introduction", () => {
    const t = getMessages("pt").seek;
    const html = renderToStaticMarkup(<SearchPageHeading t={t} />);
    expect(html.match(/<h1>/g)).toHaveLength(1);
    expect(html).toContain(t.title);
    expect(html).toContain(t.intro);
  });
});
