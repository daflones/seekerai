import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ admin: vi.fn(), from: vi.fn(), eq: vi.fn(), in: vi.fn(), select: vi.fn(), order: vi.fn(), limit: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: mocks.admin }));
vi.mock("next/cache", () => ({ unstable_cache: <T,>(fn: T) => fn }));
import { publicLandingContent } from "./landing-server";

let setting: unknown;
const sites = [{ slug: "segundo-site", nome: "Segundo" }, { slug: "primeiro-site", nome: "Primeiro" }];
beforeEach(() => {
  vi.clearAllMocks();
  setting = { video_enabled: false, video_urls: {}, showcase_slugs: ["primeiro-site", "site-retirado", "segundo-site"] };
  mocks.admin.mockReturnValue({ from: mocks.from });
  mocks.limit.mockResolvedValue({ data: sites });
  mocks.in.mockResolvedValue({ data: sites });
  mocks.order.mockReturnValue({ limit: mocks.limit });
  mocks.from.mockImplementation((table) => {
    if (table === "app_settings") return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { value: setting } }) }) }) };
    return { select: mocks.select.mockReturnValue({ eq: mocks.eq.mockReturnValue({ in: mocks.in, order: mocks.order }) }) };
  });
});

describe("vitrine pública com curadoria", () => {
  it("consulta somente sites publicados selecionados e mantém a ordem editorial", async () => {
    const result = await publicLandingContent();
    expect(mocks.select).toHaveBeenCalledWith("slug,nome");
    expect(mocks.eq).toHaveBeenCalledWith("publicado", true);
    expect(mocks.in).toHaveBeenCalledWith("slug", ["primeiro-site", "site-retirado", "segundo-site"]);
    expect(result.sites).toEqual([{ slug: "primeiro-site", name: "Primeiro" }, { slug: "segundo-site", name: "Segundo" }]);
  });

  it("sem seleção, cai para os sites publicados mais recentes", async () => {
    setting = null;
    const result = await publicLandingContent();
    expect(mocks.in).toHaveBeenCalledWith("slug", ["dona-fulo-bh-belo-horizonte", "art-naty-tattoo-studio-rio-de-janeiro"]);
    expect(mocks.eq).toHaveBeenCalledWith("publicado", true);
    expect(mocks.order).toHaveBeenCalledWith("created_at", { ascending: false });
    expect(mocks.limit).toHaveBeenCalledWith(120);
    expect(result.sites).toEqual([{ slug: "segundo-site", name: "Segundo" }, { slug: "primeiro-site", name: "Primeiro" }]);
  });

  it("resolve um site real por nicho a partir de leads.categoria", async () => {
    mocks.limit.mockResolvedValue({ data: [
      { slug: "tattoo-real", nome: "Tattoo Real", leads: { categoria: "Estúdio de tatuagem" } },
      { slug: "barbearia-real", nome: "Barbearia Real", leads: { categoria: "Barbearia" } },
      { slug: "sem-nicho", nome: "Sem Nicho", leads: null },
    ] });
    const result = await publicLandingContent();
    expect(result.nicheSites).toEqual([
      { slug: "barbearia-real", name: "Barbearia Real" },
      null, null,
      { slug: "tattoo-real", name: "Tattoo Real" },
    ]);
  });
});


describe("curated feature preview", () => {
  it("selects the published Dona Fulô independently of the visitor language", async () => {
    mocks.in.mockResolvedValue({ data: [{ slug: "dona-fulo-bh-belo-horizonte", nome: "Dona Fulô | BH" }] });
    mocks.limit.mockResolvedValue({ data: [{ slug: "international-site", nome: "International", lang: "en" }] });
    const result = await publicLandingContent("fr");
    expect(result.featureSite).toEqual({ slug: "dona-fulo-bh-belo-horizonte", name: "Dona Fulô | BH" });
    expect(result.sites).toEqual([{ slug: "international-site", name: "International" }]);
    expect(mocks.eq).toHaveBeenCalledWith("publicado", true);
  });
});

it("uses the published, localized Art Naty hero with the existing admin picker", async () => {
  const slug = "art-naty-tattoo-studio-rio-de-janeiro";
  setting = { ...setting as object, hero_slug: slug };
  mocks.from.mockImplementation((table) => {
    if (table === "app_settings") return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { value: setting } }) }) }) };
    return { select: () => ({ eq: (column: string, value: string) => column === "slug"
      ? { eq: () => ({ maybeSingle: async () => ({ data: { slug: value, nome: "Art Naty", lang: "pt" } }) }) }
      : { in: mocks.in, order: mocks.order } }) };
  });
  const result = await publicLandingContent("it");
  expect(result.heroSite).toEqual({ slug, name: "Art Naty" });
});

it.each([undefined, "savatore-burger-itaim-paulista-sao-paulo"])("uses Art Naty in place of the old hero %s", async hero_slug => {
  const slug = "art-naty-tattoo-studio-rio-de-janeiro";
  setting = { ...setting as object, hero_slug };
  mocks.in.mockResolvedValue({ data: [{ slug, nome: "Art Naty" }] });
  expect((await publicLandingContent()).heroSite).toEqual({ slug, name: "Art Naty" });
});
