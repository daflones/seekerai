import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

// Expiração de ciclo pago: assinatura "active" com current_period_end no
// passado vira "past_due" — corta o acesso pago até a próxima confirmação
// de pagamento (confirm_plan_payment reativa a mesma linha). Cobre os
// provedores sem webhook de fim de ciclo (PIX avulso MercosulPay, Checkout
// Pro do Mercado Pago) e qualquer buraco de entrega do Stripe.
// Os gates de acesso também checam a data — esta varredura mantém o
// status do banco coerente pra relatórios/admin.
export async function GET(request: NextRequest) {
  const admin = createSupabaseAdminClient();
  // Aceita o secret de ambiente OU a chave do pg_cron (internal_kv).
  const key = request.headers.get("x-internal-key");
  if (key !== process.env.INTERNAL_CRON_SECRET) {
    const { data } = await admin.from("internal_kv")
      .select("value").eq("key", "cron_auth").maybeSingle();
    if (!data || key !== data.value) {
      return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
    }
  }
  const { data, error } = await admin.from("subscriptions")
    .update({ status: "past_due" })
    .eq("status", "active")
    .lt("current_period_end", new Date().toISOString())
    .select("id,user_id,provider");
  if (error) {
    return NextResponse.json({ error: "Falha ao expirar assinaturas." }, { status: 500 });
  }
  const byProvider: Record<string, number> = {};
  for (const row of data ?? []) {
    byProvider[row.provider] = (byProvider[row.provider] ?? 0) + 1;
  }
  return NextResponse.json({ expired: (data ?? []).length, byProvider });
}
