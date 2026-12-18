import { CheckoutReturn } from "@/components/checkout-success";
import { SplashScreen } from "@/components/splash-screen";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { unstable_cache } from "next/cache";
import { PrivateShell } from "@/components/private-shell";
import { getLocale, getTheme } from "@/lib/i18n";
import { getMessages } from "@/lib/i18n/messages";

export const dynamic = "force-dynamic";

// Configurações globais (iguais pra todo usuário) — cache de 2min em vez de
// uma consulta por navegação.
const cachedSetting = unstable_cache(
  async (key: string) => {
    const { data } = await createSupabaseAdminClient().from("app_settings").select("value").eq("key", key).maybeSingle();
    return { data };
  },
  ["app-setting-v1"],
  { revalidate: 120 },
);
export const metadata: Metadata = { title: "Minha plataforma", robots: { index: false, follow: false } };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [session, loc, theme] = await Promise.all([requireSession(), getLocale(), getTheme()]);
  const t = getMessages(loc.lang);
  // O claim da cota diária (escrita) acontece 1x/dia no middleware — aqui
  // basta ler o estado (saldo já vem na resposta).
  // Todas as leituras do shell saem em paralelo — uma única "rodada" de
  // espera por navegação em vez de três seriais.
  const admin = createSupabaseAdminClient();
  const [{ data: daily }, { count: unread }, { data: lastSub }, { data: paidRow }, { data: winRow }, { data: firstRow }] = await Promise.all([
    session.supabase.rpc("daily_credit_state"),
    session.supabase.from("notifications").select("id", { count: "exact", head: true })
      .eq("user_id", session.user.id).eq("lida", false),
    session.supabase.from("subscriptions").select("status,current_period_end")
      .eq("user_id", session.user.id)
      .order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    admin.from("payments").select("id").eq("user_id", session.user.id).eq("status", "paid").limit(1),
    cachedSetting("winback_discount_pct"),
    cachedSetting("first_purchase_discount_pct"),
  ]);
  const saldo = (daily as { saldo?: number } | null)?.saldo ?? null;
  const lapsed = !!lastSub && !["active", "pending"].includes(lastSub.status ?? "");
  const hasPaid = (paidRow ?? []).length > 0;
  const pct = (v: unknown) => Math.min(90, Math.max(0, Math.trunc(Number(v ?? 0)) || 0));
  const renewal: { mode: "renew" | "first"; pct: number } | null =
    lapsed ? { mode: "renew", pct: hasPaid ? pct(winRow?.value) : 0 }
    : !hasPaid && pct(firstRow?.value) > 0 ? { mode: "first", pct: pct(firstRow?.value) }
    : null;
  // Foto do provedor OAuth (Google guarda avatar_url/picture no
  // user_metadata) — cai pras iniciais quando não existe.
  const meta = session.user.user_metadata as { avatar_url?: string; picture?: string } | undefined;
  const avatarUrl = meta?.avatar_url ?? meta?.picture ?? null;
  return <>
    <PrivateShell
      admin={session.profile.role === "admin"}
      name={session.profile.nome}
      email={session.user.email ?? ""}
      avatar={avatarUrl}
      credits={saldo}
      unread={unread ?? 0}
      renewal={renewal}
      t={t.shell}
      locale={loc}
      theme={theme}
    >{children}</PrivateShell>
    <SplashScreen />
    <CheckoutReturn lang={loc.lang} />
  </>;
}
