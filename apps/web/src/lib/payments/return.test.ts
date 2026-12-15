import { describe, expect, it } from "vitest";
import { cleanOrigin, returnState, stripeReference } from "./return";

describe("hosted checkout return", () => {
  it("retains the exact Stripe session without storing a checkout fragment", () => {
    expect(stripeReference("https://checkout.stripe.com/c/pay/cs_live_87hA0B?x=y#private")).toBe("cs_live_87hA0B");
    expect(stripeReference("https://checkout.stripe.com/pay/cs_test_123")).toBe("cs_test_123");
    expect(stripeReference("https://example.test/pay/unknown")).toBe("");
  });
  it("does not turn a pending upgrade, missing payment or cancellation into a success", () => {
    expect(returnState(null, true)).toBe("checking");
    expect(returnState("processing", true)).toBe("checking");
    expect(returnState(null, false)).toBe("checking");
    expect(returnState("pending", false)).toBe("checking");
    expect(returnState("pending", true)).toBe("cancelled");
    expect(returnState("expired", false)).toBe("failed");
    expect(returnState("failed", false)).toBe("failed");
    expect(returnState("paid", true)).toBe("paid");
  });
  it("restores the workspace without reopening campaign checkout or purchase gates", () => {
    expect(cleanOrigin("/app/planos?method=pix&checkout=pro#creditos")).toBe("/app/planos#creditos");
    expect(cleanOrigin("/app/criar?tab=social&paywall=1")).toBe("/app/criar?tab=social");
    expect(cleanOrigin("//example.test/app")).toBe("/app");
    expect(cleanOrigin("javascript:alert(1)")).toBe("/app");
  });
});
