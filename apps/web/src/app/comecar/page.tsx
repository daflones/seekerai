import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignupQuiz } from "@/components/signup-quiz";
import { readFlowSettings } from "@/lib/onboarding-settings";
import { verifiedSession } from "@/lib/auth/session";
import { authReady } from "@/lib/auth/config";
import { getLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/i18n/messages";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Começar", robots: { index: false, follow: false } };

// Entrada compartilhada pelos CTAs e pelos links antigos de campanhas.
export default async function ComecarPage({ searchParams }: {
  searchParams: Promise<{ plano?: string }>;
}) {
  const [session, loc, params, settings] = await Promise.all([
    verifiedSession(), getLocale(), searchParams, readFlowSettings(),
  ]);
  const plan = typeof params.plano === "string" && /^[a-z0-9-]{1,40}$/.test(params.plano)
    ? params.plano : undefined;
  const query = plan ? `?plano=${plan}` : "";
  if (session) redirect(`/app${query}`);
  if (!settings.signup_receptionist) redirect(`/cadastro${query}`);
  const msgs = getMessages(loc.lang);
  return <SignupQuiz plan={plan} loc={loc} t={msgs.quiz} at={msgs.auth}
    siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ""} available={authReady()} />;
}
