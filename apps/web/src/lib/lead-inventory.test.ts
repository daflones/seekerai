import { describe, expect, it } from "vitest";
import { leadInventory, matchesLead, saleAmount } from "./lead-inventory";
import type { LeadRow } from "./app-client";

describe("lead pipeline", () => {
  it("combines only the linked studio and social creations, ignoring archived brand versions", () => {
    const data = leadInventory(["a", "b"], { a: ["generate_post", "sales_reply"], b: [] },
      [{ id: "a", sites: [{ slug: "one", nome: "One", publicado: true }] }, { id: "b", sites: [] }],
      [
        { id: "ws-b", lead_id: "b", brand_kits: [{ status: "arquivado" }], social_posts: [{ count: 0 }] },
        { id: "ws-a", lead_id: "a", brand_kits: [{ status: "rascunho" }, { status: "aprovado" }], social_posts: [{ count: 4 }] },
      ]);
    expect(data.a).toMatchObject({ posts: 5, kit: "aprovado", workspace: "ws-a" });
    expect(data.b).toMatchObject({ posts: 0, kit: "none", sites: [] });
    expect(leadInventory(["b"], {}, null, null).b).toMatchObject({ posts: null, kit: null, sites: null });
  });

  it("finds a contact across accents, locations and phone formatting", () => {
    const lead = { nome: "Dona Fulô", cidade: "Teresópolis", telefone: "(21) 90000-9012" } as LeadRow;
    expect(matchesLead(lead, "fulo teresopolis")).toBe(true);
    expect(matchesLead(lead, "21 900009012")).toBe(true);
    expect(matchesLead(lead, "outro")).toBe(false);
  });

  it.each([["1.490,50", 1490.5], ["1,490.50", 1490.5], ["1490.50", 1490.5], ["0", 0],
    ["1.490", 1490], ["", null], ["..1", null], ["100000000", null], ["1,50,00", null]] as const)(
    "interprets the won amount %s without multiplying cents", (input, expected) => expect(saleAmount(input)).toBe(expected),
  );
});
