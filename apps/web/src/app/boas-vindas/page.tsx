import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { WelcomeQuiz } from "@/components/welcome-quiz";
import { getLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/i18n/messages";
import { readFlowSettings } from "@/lib/onboarding-settings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Boas-vindas", robots: { index: false, follow: false } };

export default async function BoasVindasPage({ searchParams }: {
  searchParams: Promise<{ plano?: string }>;
}) {
  const [{ profile, supabase }, loc, params, settings] = await Promise.all([
    requireSession("/boas-vindas"), getLocale(), searchParams, readFlowSettings(),
  ]);
  if (profile.onboarding_visto_em) redirect("/app");
  const plan = typeof params.plano === "string" && /^[a-z0-9-]{1,40}$/.test(params.plano)
    ? params.plano : null;
  const { data } = await supabase.from("profiles").select("signup_quiz_em").eq("id", profile.id).maybeSingle();
  const messages = getMessages(loc.lang);
  return <WelcomeQuiz name={profile.nome} plan={plan} t={messages.welcome} quiz={messages.quiz}
    full={!data?.signup_quiz_em} autoSearch={settings.onboarding_auto_search} />;
}
