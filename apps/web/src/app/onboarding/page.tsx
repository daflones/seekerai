import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { getLocale } from "@/lib/i18n";
import { onbLang } from "@/lib/onboarding-i18n";
import { OnboardingFlow } from "@/components/onboarding-flow";

// Onboarding dedicado, fora do shell do app: carrega leve (só sessão +
// locale), sem as consultas do layout privado — a pessoa sai do
// cadastro e cai direto aqui.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Boas-vindas ao SeekerAI", robots: { index: false, follow: false } };

export default async function OnboardingPage({ searchParams }: {
  searchParams: Promise<{ plano?: string; replay?: string; lang?: string }>;
}) {
  const [{ user, profile }, params, loc] = await Promise.all([requireSession("/onboarding"), searchParams, getLocale()]);
  const plano = typeof params.plano === "string" && /^[a-z0-9-]{1,40}$/.test(params.plano) ? params.plano : null;
  // ?lang= força o idioma (cookie/IP da sessão é o padrão).
  const lang = onbLang(typeof params.lang === "string" ? params.lang : loc.lang);
  // Contas de teste e admins podem reentrar infinito, sem ?replay.
  const testUser = profile.role === "admin"
    || (process.env.ONBOARDING_TEST_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).includes(user.email?.toLowerCase() ?? "");
  // Já viu o onboarding e não pediu replay → vai direto pro app.
  if (profile.onboarding_visto_em && params.replay !== "1" && !testUser) redirect("/app");
  return <OnboardingFlow nome={profile.nome ?? ""} plano={plano} lang={lang} />;
}
