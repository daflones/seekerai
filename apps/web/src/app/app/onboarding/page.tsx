import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { getLocale } from "@/lib/i18n";
import { OnboardingFlow } from "@/components/onboarding-flow";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Boas-vindas ao SeekerAI", robots: { index: false, follow: false } };

export default async function OnboardingPage({ searchParams }: {
  searchParams: Promise<{ plano?: string; replay?: string }>;
}) {
  const [{ profile }, params, loc] = await Promise.all([requireSession("/app/onboarding"), searchParams, getLocale()]);
  const plano = typeof params.plano === "string" && /^[a-z0-9-]{1,40}$/.test(params.plano) ? params.plano : null;
  // Já viu o onboarding e não pediu replay → vai direto pro app.
  if (profile.onboarding_visto_em && params.replay !== "1") redirect("/app");
  return <OnboardingFlow nome={profile.nome ?? ""} plano={plano} lang={loc.lang} />;
}
