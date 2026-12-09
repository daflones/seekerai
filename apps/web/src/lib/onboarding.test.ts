import { describe, expect, it, vi } from "vitest";
import { radarDestination } from "./onboarding";
import { readFlowSettings } from "./onboarding-settings";

const { rows } = vi.hoisted(() => ({ rows: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({ from: () => ({ select: () => ({ in: rows }) }) }),
}));

describe("onboarding", () => {
  it("defaults to signup and manual search when settings are absent or unavailable", async () => {
    rows.mockResolvedValueOnce({ data: [] }).mockRejectedValueOnce(new Error("offline"));
    for (let i = 0; i < 2; i++) {
      expect(await readFlowSettings()).toEqual({ signup_receptionist: false, onboarding_auto_search: false });
    }
    expect(radarDestination(false)).toBe("/app/buscar");
  });
  it.each([true, false])("keeps both switches independent (receptionist: %s)", async (chat) => {
    rows.mockResolvedValueOnce({ data: [
      { key: "signup_receptionist", value: chat }, { key: "onboarding_auto_search", value: !chat },
    ] });
    const settings = await readFlowSettings();
    expect(settings.signup_receptionist).toBe(chat);
    expect(radarDestination(settings.onboarding_auto_search, "pro"))
      .toBe(chat ? "/app/buscar?plano=pro" : "/app/buscar?primeira=1&plano=pro");
  });
});
