import type { Metadata } from "next";
import { BeautySite } from "@/components/site/beauty-site";
import { DEMO_SITE_SLUG, onboardingDemoSite } from "@/lib/onboarding-demo-site";

// Site pronto de exemplo do onboarding — o mesmo template dos sites
// gerados (direção de arte + blueprint), com dados fixos. Público, sem
// sessão e sem banco: o tour mostra num iframe. ?lang=en|es traduz.
export const metadata: Metadata = { title: "Horizonte Barbearia", robots: { index: false, follow: false } };

export default async function OnboardingSitePronto({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { lang } = await searchParams;
  return <BeautySite slug={DEMO_SITE_SLUG} config={onboardingDemoSite(typeof lang === "string" ? lang : "pt")} />;
}
