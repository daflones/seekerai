import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DashboardOverview } from "./dashboard-overview";
import { getMessages } from "@/lib/i18n/messages";
import { getWorkspaceMessages } from "@/lib/i18n/workspace-messages";
import { WorkspaceShell } from "./workspace-shell";

vi.mock("next/navigation", () => ({ usePathname: () => "/app/criar", useSearchParams: () => new URLSearchParams("tab=social") }));

describe("customer workspace presentation", () => {
  it("keeps every supported language translated", () => {
    for (const lang of ["pt", "en", "es", "fr", "de", "it"] as const) {
      const labels = getWorkspaceMessages(lang);
      expect(Object.keys(labels)).toEqual(Object.keys(getWorkspaceMessages("pt")));
      expect(Object.values(labels).every(text => text.trim().length > 0)).toBe(true);
      if (lang !== "pt") expect(labels.overviewIntro).not.toBe(getWorkspaceMessages("pt").overviewIntro);
    }
  });
  it("links the studio submenu to real existing tabs and selects the current tab", () => {
    const html = renderToStaticMarkup(<WorkspaceShell name="Eduardo" email="user@example.test" admin={false} credits={87} theme="dark" t={getMessages("pt").shell}><p>content</p></WorkspaceShell>);
    expect(html.match(/<a\b[^>]*href="\/app\/criar\?tab=social"[^>]*>/)?.[0]).toContain('aria-current="page"');
    expect(html).toContain('href="/app/criar?tab=creations"');
    expect(html).toContain('href="/app/planos#creditos"');
    expect(html).not.toContain('href="/admin"');
    expect(html).toContain('aria-label="Abrir navegação"');
  });
  it("separates unavailable data from an empty account and keeps site/lead actions valid", () => {
    const html = renderToStaticMarkup(<DashboardOverview lang="pt" name="Eduardo" t={getMessages("pt").dash} credits={null} totalLeads={0} totalSites={null} pipeline={{ new: 0, contact: null, proposal: 0, won: 0 }} sites={[]} leads={[]} sitesError />);
    expect(html).toContain("Não foi possível carregar este resumo");
    expect(html).toContain("Encontre um negócio e comece");
    expect(html).toContain("—");
    expect(html).toContain('href="/app/criar?tab=posts"');
    expect(html).not.toContain("NaN");
  });
});
