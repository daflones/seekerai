import type { BillingPeriod } from "@/lib/plans/periods";

export type CheckoutSelection = {
  slug: string;
  pack: boolean;
  method: "card" | "pix";
  period: BillingPeriod;
  recurring: boolean;
};

const KEY = "seekerai:checkout:v2";
const MAX_AGE = 24 * 60 * 60 * 1000;

export type ReturnState = "checking" | "waiting" | "paid" | "failed" | "cancelled";
export type CheckoutAttempt = {
  ref: string;
  from: string;
  started: number;
  offset: number;
  resume: boolean;
  selection?: CheckoutSelection;
};

export function stripeReference(url: string): string {
  try {
    return new URL(url).pathname.match(/\/(?:c\/)?pay\/(cs_(?:test|live)_[a-zA-Z0-9]+)\/?$/)?.[1] ?? "";
  } catch { return ""; }
}

export function cleanOrigin(raw: string): string {
  // Only local workspace routes. Never replay campaign or paywall triggers.
  const url = new URL(raw, "https://local.invalid");
  if (url.origin !== "https://local.invalid" || !/^\/app(?:\/|$)/.test(url.pathname)) return "/app";
  for (const key of ["checkout", "method", "paywall", "plano", "session_id", "external_reference"]) url.searchParams.delete(key);
  return url.pathname + url.search + url.hash;
}

export function leaveForCheckout(url: string, reference?: string, resume = false, selection?: CheckoutSelection) {
  // Per tab: a second tab or an older active plan cannot validate this purchase.
  // Never store the checkout URL (it may contain a secret fragment).
  try {
    const attempt: CheckoutAttempt = {
      ref: reference || stripeReference(url),
      from: cleanOrigin(location.pathname + location.search + location.hash),
      started: Date.now(), offset: window.scrollY, resume, selection,
    };
    sessionStorage.setItem(KEY, JSON.stringify(attempt));
  } catch { /* Storage may be disabled; never block the hosted checkout. */ }
  location.assign(url);
}

export function clearAttempt() {
  try { sessionStorage.removeItem(KEY); } catch { /* restricted storage */ }
}

export function readAttempt(): CheckoutAttempt | null {
  try {
    const item = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as CheckoutAttempt | null;
    if (!item || typeof item.from !== "string" || typeof item.ref !== "string" ||
        !Number.isFinite(item.started) || Date.now() - item.started > MAX_AGE) return null;
    return { ...item, from: cleanOrigin(item.from) };
  } catch { return null; }
}

export function returnState(status: string | null, cancelled: boolean): ReturnState {
  if (status === "paid") return "paid";
  if (status === "failed" || status === "expired" || status === "refunded") return "failed";
  if ((cancelled && status === "pending") || status === "cancelled" || status === "canceled") return "cancelled";
  return "checking";
}
