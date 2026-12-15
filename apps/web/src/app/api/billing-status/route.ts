import { NextResponse, type NextRequest } from "next/server";
import { verifiedSession } from "@/lib/auth/session";
import { declineKey } from "@/lib/payments/decline";
import { liveSubscriptionFilter } from "@/lib/plans/capabilities";

// Polling leve pro modal PIX e pro retorno do checkout de cartão:
// diz se o pagamento confirmou (webhook já gravou), qual plano ativou
// e quanto saldo a carteira tem agora.
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = await verifiedSession();
  if (!session) {
    return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  }
  const ref = request.nextUrl.searchParams.get("ref")?.trim() ?? "";

  const [{ data: wallet }, { data: sub }] = await Promise.all([
    session.supabase.from("credit_wallets").select("saldo")
      .eq("user_id", session.user.id).maybeSingle(),
    session.supabase.from("subscriptions")
      .select("status,plans:plan_id(slug,nome,creditos_mensais)")
      .eq("user_id", session.user.id).eq("status", "active")
      .or(liveSubscriptionFilter()).maybeSingle(),
  ]);
  const subPlan = sub?.plans as { slug?: string; nome?: string; creditos_mensais?: number } | null;

  // Only a matching, user-owned transaction is evidence of payment.
  // The current subscription is independent (it may predate this upgrade).
  const pay = /^[\w:.-]{4,300}$/.test(ref)
    ? (await session.supabase.from("payments")
        .select("status,metadata,amount_cents,currency,method,plans:plan_id(nome,creditos_mensais)")
        .eq("user_id", session.user.id).eq("provider_ref", ref).maybeSingle()).data
    : null;
  const meta = pay?.metadata as { credits?: unknown; mp_status_detail?: unknown } | null;
  const purchased = pay?.plans as { nome?: string; creditos_mensais?: number } | null;
  const credits = typeof meta?.credits === "number" && meta.credits > 0
    ? meta.credits : purchased?.creditos_mensais ?? null;
  return NextResponse.json({
    status: pay?.status ?? null,
    purchaseName: purchased?.nome ?? null,
    amount: pay?.amount_cents ?? null,
    currency: pay?.currency ?? null,
    method: pay?.method ?? null,
    reason: typeof meta?.mp_status_detail === "string" ? declineKey(meta.mp_status_detail) : null,
    active: sub?.status === "active",
    planSlug: subPlan?.slug ?? null,
    planName: subPlan?.nome ?? null,
    credits,
    saldo: wallet?.saldo ?? 0,
  }, { headers: { "Cache-Control": "no-store" } });
}
