import { beforeEach, describe, expect, it, vi } from "vitest";
import { previewPlanCards } from "./preview";
import { GET } from "@/app/api/plans-public/route";

const state = vi.hoisted(() => ({ source: "database", plans: [] as unknown[], hiddenPlans: [] as string[] }));
vi.mock("@/lib/plans/server", () => ({ publicPlanCards: async () => ({ plans: state.plans, source: state.source }) }));
vi.mock("@/lib/i18n", () => ({ getLocale: async () => ({ lang: "pt", region: "BR", currency: "brl", isBrazil: true }), planIntlCents: () => 1500 }));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: () => ({ from(table: string) {
  let key = "";
  const query = {
    select() { return query; },
    eq(column: string, value: string) { if (column === "key") key = value; return query; },
    maybeSingle() { return Promise.resolve(result()); },
    then(resolve: (value: unknown) => void) { resolve(result()); },
  };
  function result() {
    if (table === "plans") return { data: [{ slug: "essencial", creditos_mensais: 133 }] };
    const settings: Record<string, unknown> = { first_purchase_discount_pct: 20, checkout_hidden: { plans: state.hiddenPlans, packs: [] }, credit_packs: [{ id: "pack-admin", credits: 71, brlCents: 3271, intlCents: 501 }] };
    return { data: { value: settings[key] } };
  }
  return query;
} }) }));

beforeEach(() => {
  state.source = "database";
  state.hiddenPlans = [];
  const plan = structuredClone(previewPlanCards[0]);
  plan.name = "Plano configurado no admin";
  plan.priceCents = 12345;
  plan.content.badge = "Destaque do admin";
  plan.content.description = "Descrição editada no painel.";
  plan.content.cta = "Escolher minha configuração";
  plan.content.features = [{ id: "admin", text: "Recurso publicado no painel", highlight: true, visible: true, icon: "bot" }, { id: "hidden", text: "Benefício ocultado", highlight: false, visible: false, icon: "check" }];
  state.plans = [plan];
});

describe("published admin plan offers", () => {
  it("returns the admin name, pricing, badge, description, CTA, visible features and actual monthly allowance", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.plans[0]).toMatchObject({ name: "Plano configurado no admin", wasCents: 12345, priceCents: 9876, cta: "Escolher minha configuração", creditsPerCycle: 133, content: { badge: "Destaque do admin", description: "Descrição editada no painel.", features: [{ id: "admin", text: "Recurso publicado no painel", icon: "bot", highlight: true }] } });
    expect(JSON.stringify(data)).not.toContain("Benefício ocultado");
    expect(data.packs[0]).toEqual({ id: "pack-admin", credits: 71, priceCents: 3271 });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
  it("does not offer admin-hidden plans", async () => {
    state.hiddenPlans = ["essencial"];
    const data = await (await GET()).json();
    expect(data.plans).toEqual([]);
    expect(data.packs).toHaveLength(1);
  });
  it("does not substitute seed/sample plans if the configured catalog is unavailable", async () => {
    for (const source of ["preview", "unavailable"]) {
      state.source = source;
      const res = await GET();
      expect(res.status).toBe(503);
      expect(await res.json()).not.toHaveProperty("plans");
    }
  });
});
