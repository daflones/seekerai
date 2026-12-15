import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import ts from "typescript";

const source = readFileSync(new URL("../../../../../supabase/functions/billing-checkout/index.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

function setup(failStripe = false) {
  let handler: (req: Request) => Promise<Response> = async () => new Response("missing handler", { status: 500 });
  const writes: { table: string; operation: string; value: Record<string, unknown> }[] = [];
  const sessions: URLSearchParams[] = [];
  const queried: string[] = [];
  const db = { from(table: string) {
    const query = {
      select() { return query; }, eq() { return query; }, limit() { return query; },
      insert(value: Record<string, unknown>) { writes.push({ table, operation: "insert", value }); return query; },
      update(value: Record<string, unknown>) { writes.push({ table, operation: "update", value }); return query; },
      maybeSingle() { return Promise.resolve({ data: { stripe_customer_id: "cus_test", nome: "Test" }, error: null }); },
      then(resolve: (value: unknown) => void) { resolve({ data: null, error: null }); },
    };
    return query;
  } };
  const httpError = (status: number, message: string) => Object.assign(new Error(message), { status });
  const common = {
    optionalEnv: () => "https://app.example.test", serviceClient: () => db,
    requirePost: () => {}, requireUser: async () => ({ id: "user-1", email: "test@example.test" }),
    readJson: (req: Request) => req.json(),
    isRecord: (value: unknown) => Boolean(value && typeof value === "object" && !Array.isArray(value)),
    httpError, json: (data: unknown) => Response.json(data),
    fail: (error: Error & { status?: number }) => Response.json({ error: error.message }, { status: error.status ?? 500 }),
  };
  const secrets = {
    requireSecret: async () => "sk_test_fixture",
    getSetting: async (key: string, fallback: unknown) => key === "pix_provider" ? "mercosulpay" : key === "credit_packs" ? [{ id: "pack50", credits: 50, brlCents: 1897, intlCents: 199 }] : fallback,
  };
  const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
    queried.push(input);
    if (input.includes("/customers/")) return Response.json({ id: "cus_test" });
    if (input === "https://api.stripe.com/v1/checkout/sessions") {
      sessions.push(new URLSearchParams(String(init?.body)));
      if (failStripe) return Response.json({ error: { message: "Pix unavailable" } }, { status: 400 });
      return Response.json({ id: "cs_test_session", url: "https://checkout.stripe.com/c/pay/cs_test_session" });
    }
    throw new Error("Unexpected provider request: " + input);
  });
  const run = new Function("require", "Deno", "fetch", "crypto", "exports", compiled + "; return { createStripeSession };");
  const helpers = run((name: string) => name.includes("common") ? common : secrets, { serve(fn: typeof handler) { handler = fn; } }, fetchMock, crypto, {});
  return { recurringPlanSession: () => helpers.createStripeSession({ id: "plan-pro", slug: "pro", nome: "Pro", preco_centavos: 4997 }, "user-1", "cus_test", "brl", 4997, 1, "Mensal", undefined, true), request: (body: Record<string, unknown>) => handler(new Request("https://edge.example.test", { method: "POST", body: JSON.stringify(body) })), writes, sessions, queried };
}

describe("hosted Stripe PIX credit checkout", () => {
  it("uses Stripe even when the legacy PIX setting points to MercosulPay, preserving configured credits and webhook metadata", async () => {
    const t = setup();
    const res = await t.request({ creditPack: true, packId: "pack50", method: "pix", currency: "brl", credits: 999999, amount: 1 });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ provider: "stripe", method: "pix", reference: "cs_test_session", checkoutUrl: "https://checkout.stripe.com/c/pay/cs_test_session" });
    expect(t.sessions[0].get("success_url")).toContain("checkout=creditos&session_id={CHECKOUT_SESSION_ID}");
    expect(t.sessions[0].get("mode")).toBe("payment");
    expect(t.sessions[0].get("allowed_payment_method_types[0]")).toBe("pix");
    expect(t.sessions[0].get("line_items[0][price_data][unit_amount]")).toBe("1897");
    expect(t.sessions[0].get("metadata[credits]")).toBe("50");
    expect(t.sessions[0].get("metadata[user_id]")).toBe("user-1");
    expect(t.sessions[0].get("metadata[kind]")).toBe("credit_pack");
    expect(t.writes.find(w => w.operation === "insert")?.value.provider).toBe("stripe");
    expect(t.writes.some(w => w.value.provider_ref === "cs_test_session")).toBe(true);
    expect(t.queried.every(url => url.startsWith("https://api.stripe.com/"))).toBe(true);
  });
  it("marks a failed Stripe session without creating a charge or QR with another provider", async () => {
    const t = setup(true);
    const res = await t.request({ creditPack: true, packId: "pack50", method: "pix", currency: "brl" });
    expect(res.status).toBe(502);
    expect(t.writes.some(w => w.operation === "update" && w.value.status === "failed")).toBe(true);
    expect(t.queried.some(url => /mercosul/i.test(url))).toBe(false);
    expect(await res.json()).not.toHaveProperty("qrCode");
  });
  it("preserves customer-authorized recurring PIX for plans through a Stripe subscription", async () => {
    const t = setup();
    await t.recurringPlanSession();
    const params = t.sessions[0];
    expect(params.get("success_url")).toContain("checkout=sucesso&session_id={CHECKOUT_SESSION_ID}");
    expect(params.get("mode")).toBe("subscription");
    expect(params.get("allowed_payment_method_types[0]")).toBe("pix");
    expect(params.get("line_items[0][price_data][recurring][interval]")).toBe("month");
    expect(params.get("payment_method_options[pix][mandate_options][amount]")).toBe("4997");
    expect(params.get("payment_method_options[pix][mandate_options][payment_schedule]")).toBe("monthly");
  });
  it("rejects PIX outside BRL before creating any payment", async () => {
    const t = setup();
    const res = await t.request({ creditPack: true, packId: "pack50", method: "pix", currency: "usd" });
    expect(res.status).toBe(400);
    expect(t.writes).toHaveLength(0);
    expect(t.queried).toHaveLength(0);
  });
});
