// MRR pelo valor REAL pago: assinatura vale a última cobrança de plano que o
// usuário pagou, normalizada pra mensal — nunca o preço de tabela atual.
// Assim legados (preço antigo, cupom de 1ª compra) seguem valendo o que
// pagaram; só quem nunca pagou (cortesia/admin) sai do cálculo.
import {
  addCents, emptyTotals, PAY_CURRENCIES, payCurrency,
  type CurTotals, type PayCurrency,
} from "@/lib/admin/money";

export interface PaidPlanPay {
  user_id: string | null;
  plan_id: string | null;
  amount_cents: number | null;
  currency?: string | null;
  metadata?: unknown;
}

export interface MrrSub {
  user_id: string | null;
  plan_id?: string | null;
  billing_months?: number | null;
  currency?: string | null;
}

const kindOf = (p: PaidPlanPay): string => {
  const k = (p.metadata as Record<string, unknown> | null)?.kind;
  return typeof k === "string" ? k : "plan";
};

/** Período que o pagamento cobriu (checkout PIX avulso guarda months/period). */
const paySpan = (p: PaidPlanPay): number | null => {
  const m = p.metadata as Record<string, unknown> | null;
  const n = Number(m?.period_months ?? m?.months ?? m?.period);
  return Number.isFinite(n) && n >= 1 && n <= 36 ? n : null;
};

const isPlanPay = (p: PaidPlanPay) =>
  !!p.user_id && (kindOf(p) === "plan" || kindOf(p) === "renewal");

/** Índice user → último pagamento de plano pago. `pays` deve vir desc por data. */
export function lastPlanPays(pays: PaidPlanPay[]) {
  const byUser = new Map<string, PaidPlanPay>();
  const byUserPlan = new Map<string, PaidPlanPay>();
  for (const p of pays) {
    if (!isPlanPay(p)) continue;
    if (!byUser.has(p.user_id!)) byUser.set(p.user_id!, p);
    const key = `${p.user_id}:${p.plan_id ?? ""}`;
    if (!byUserPlan.has(key)) byUserPlan.set(key, p);
  }
  return { byUser, byUserPlan };
}
export type PlanPayMap = ReturnType<typeof lastPlanPays>;

export interface SubMonthly {
  cents: number;      // equivalente mensal em centavos
  cur: PayCurrency;
  months: number;     // meses cobertos pelo último pagamento
  paid: boolean;      // false = sem pagamento registrado (cortesia/admin)
}

/** Quanto a assinatura gera por mês — pelo que o assinante de fato pagou. */
export function subMonthlyCents(s: MrrSub, map: PlanPayMap): SubMonthly {
  const raw = String(s.currency ?? "brl").toLowerCase() as PayCurrency;
  const cur: PayCurrency = (PAY_CURRENCIES as readonly string[]).includes(raw) ? raw : "brl";
  const months = Math.min(36, Math.max(1, Number(s.billing_months) || 1));
  const p = map.byUserPlan.get(`${s.user_id ?? ""}:${s.plan_id ?? ""}`)
    ?? (s.user_id ? map.byUser.get(s.user_id) : undefined);
  if (!p || !(Number(p.amount_cents) > 0)) return { cents: 0, cur, months, paid: false };
  const span = paySpan(p) ?? months;
  return {
    cents: Math.round(Number(p.amount_cents) / span),
    cur: payCurrency(p),
    months: span,
    paid: true,
  };
}

/** Soma o MRR de uma lista de assinaturas, por moeda. */
export function mrrTotals(subs: MrrSub[], map: PlanPayMap): { totals: CurTotals; free: number } {
  const totals = emptyTotals();
  let free = 0;
  for (const s of subs) {
    const m = subMonthlyCents(s, map);
    if (m.paid) addCents(totals, m.cur, m.cents);
    else free += 1;
  }
  return { totals, free };
}
