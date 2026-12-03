import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SearchConsole } from "./search-console";
import { SearchPageHeading } from "./search-ui-parts";
import { getSearchUiMessages } from "@/lib/i18n/search-ui-messages";
import { getMessages } from "@/lib/i18n/messages";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

describe("search presentation", () => {
  it("keeps translated fields and the existing submit/refinement controls", () => {
    for (const lang of ["pt", "en", "es", "fr", "de", "it"] as const) {
      const t = getMessages(lang).seek;
      const markup = renderToStaticMarkup(<SearchConsole services={[{ slug: "sites", nome: "Sites", categoria: "Digital" }]} canSearch subscribed loc={{ lang, region: "BR", currency: "brl", isBrazil: true }} t={t} />);
      const html = markup.replaceAll("&#x27;", "'").replaceAll("&amp;", "&");
      expect(html).toContain(`aria-label="${t.fServiceAria}"`);
      expect(html).toContain(`aria-label="${t.fNicheAria}"`);
      expect(html).toContain('maxLength="120"');
      expect(html).toContain('type="submit"');
      expect(html).toContain(getSearchUiMessages(lang).configure);
      expect(html).toContain(getSearchUiMessages(lang).emptyTitle);
      expect(Object.keys(getSearchUiMessages(lang))).toEqual(Object.keys(getSearchUiMessages("pt")));
    }
  });
  it("retains a single page heading and the search introduction", () => {
    const t = getMessages("pt").seek;
    const html = renderToStaticMarkup(<SearchPageHeading t={t} />);
    expect(html.match(/<h1>/g)).toHaveLength(1);
    expect(html).toContain(t.title);
    expect(html).toContain(t.intro);
  });
});
