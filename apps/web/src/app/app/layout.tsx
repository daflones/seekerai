import { CheckoutReturn } from "@/components/checkout-success";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { PrivateShell } from "@/components/private-shell";
import { getLocale, getTheme } from "@/lib/i18n";
import { getMessages } from "@/lib/i18n/messages";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Minha plataforma", robots: { index: false, follow: false } };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [session, loc, theme] = await Promise.all([requireSession(), getLocale(), getTheme()]);
  const t = getMessages(loc.lang);
  // O claim da cota diária (escrita) acontece 1x/dia no middleware — aqui
  // basta ler o estado (saldo já vem na resposta).
  const { data: daily } = await session.supabase.rpc("daily_credit_state");
  const saldo = (daily as { saldo?: number } | null)?.saldo ?? null;
  const { count: unread } = await session.supabase
    .from("notifications").select("id", { count: "exact", head: true })
    .eq("user_id", session.user.id).eq("lida", false);
  // Barra fixa de renovação/oferta na topbar: assinatura vencida ganha o
  // desconto de reativação; quem nunca teve plano ganha o de 1ª compra —
  // os dois % vêm do painel admin (app_settings).
  const admin = createSupabaseAdminClient();
  const [{ data: lastSub }, { data: paidRow }, { data: winRow }, { data: firstRow }] = await Promise.all([
    session.supabase.from("subscriptions").select("status,current_period_end")
      .eq("user_id", session.user.id)
      .order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    admin.from("payments").select("id").eq("user_id", session.user.id).eq("status", "paid").limit(1),
    admin.from("app_settings").select("value").eq("key", "winback_discount_pct").maybeSingle(),
    admin.from("app_settings").select("value").eq("key", "first_purchase_discount_pct").maybeSingle(),
  ]);
  const lapsed = !!lastSub && !["active", "pending"].includes(lastSub.status ?? "");
  const hasPaid = (paidRow ?? []).length > 0;
  const pct = (v: unknown) => Math.min(90, Math.max(0, Math.trunc(Number(v ?? 0)) || 0));
  const renewal: { mode: "renew" | "first"; pct: number } | null =
    lapsed ? { mode: "renew", pct: hasPaid ? pct(winRow?.value) : 0 }
    : !hasPaid && pct(firstRow?.value) > 0 ? { mode: "first", pct: pct(firstRow?.value) }
    : null;
  return <>
    <PrivateShell
      admin={session.profile.role === "admin"}
      name={session.profile.nome}
      email={session.user.email ?? ""}
      credits={saldo}
      unread={unread ?? 0}
      renewal={renewal}
      t={t.shell}
      locale={loc}
      theme={theme}
    >{children}</PrivateShell>
    <CheckoutReturn lang={loc.lang} />
  </>;
}
