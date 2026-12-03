import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SiteConfig } from "./sites";
import { DONA_FULO_SLUG } from "./landing-feature-preview";

const mocks = vi.hoisted(() => ({ loadSite: vi.fn(), notFound: vi.fn(() => { throw new Error("NOT_FOUND"); }) }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({ notFound: mocks.notFound }));
vi.mock("@/lib/sites", () => ({ loadSite: mocks.loadSite }));
vi.mock("@/lib/site-editor", () => ({ EDITOR_HEADER: "x-editor", editorToken: () => "private-fixture" }));
vi.mock("@/components/site/beauty-site", () => ({ BeautySite: () => null }));
vi.mock("@/components/site/barbershop-site", () => ({ BarbershopSite: () => null }));
vi.mock("@/components/site/runtime-payload", () => ({ injectSiteRuntime: (html: string) => html }));
import SitePage from "@/app/site/[slug]/page";

const original = { nome: "Dona Fulô | BH", lang: "pt", servicos: [{ nome: "Entradas" }] } as SiteConfig;
function request(slug = DONA_FULO_SLUG, preview_lang?: string) {
  return { params: Promise.resolve({ slug }), searchParams: Promise.resolve({ preview_lang }) };
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.loadSite.mockResolvedValue({ tipo: "beleza", config: original, nome: original.nome, owner_id: null, lead_id: null });
});
describe("curated first-party site preview", () => {
  it("localizes only the explicit Dona Fulô preview and preserves the original public page", async () => {
    const translated = await SitePage(request(DONA_FULO_SLUG, "fr"));
    expect(translated.props.config.lang).toBe("fr");
    expect(translated.props.config.servicos[0].nome).toBe("Entrées");
    expect(translated.props.translatedPreview).toBe(true);
    const publicPage = await SitePage(request());
    expect(publicPage.props.config).toBe(original);
    const unrelated = await SitePage(request("another-published-site", "fr"));
    expect(unrelated.props.config).toBe(original);
  });
  it("rejects customer-authored HTML in the trusted preview frame", async () => {
    mocks.loadSite.mockResolvedValue({ tipo: "custom", config: { ...original, html: "<script>untrusted()</script>" } });
    await expect(SitePage(request(DONA_FULO_SLUG, "en"))).rejects.toThrow("NOT_FOUND");
    expect(mocks.notFound).toHaveBeenCalledOnce();
  });
});
