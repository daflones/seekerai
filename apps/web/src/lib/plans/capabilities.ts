import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

// Recursos exclusivos dos planos Pro e King: editor visual de sites,
// domínio personalizado e apps do Estúdio (web/mobile). Essencial e
// contas sem assinatura não usam — admin sempre passa.
const PAID_FEATURE_PLANS = new Set(["pro", "king"]);

export function planAllowsPaidFeatures(slug: string | null | undefined): boolean {
  return typeof slug === "string" && PAID_FEATURE_PLANS.has(slug);
}

// "Assinatura viva" = status active E período pago não encerrado. O cron
// vira pra past_due, mas entre varreduras o gate precisa bloquear sozinho
// — ninguém usa de graça. Linha sem current_period_end (legado) segue
// valendo: o filtro nunca derruba por ausência de data.
export function liveSubscriptionFilter(now = new Date()): string {
  return `current_period_end.is.null,current_period_end.gt.${now.toISOString()}`;
}

export async function userPlanSlug(
  supabase: SupabaseClient, userId: string,
): Promise<string | null> {
  const { data } = await supabase.from("subscriptions")
    .select("plans(slug)")
    .eq("user_id", userId).eq("status", "active")
    .or(liveSubscriptionFilter()).limit(1).maybeSingle();
  const slug = (data?.plans as { slug?: unknown } | null)?.slug;
  return typeof slug === "string" ? slug : null;
}
