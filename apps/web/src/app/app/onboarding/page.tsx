import { redirect } from "next/navigation";

// Rota antiga — o onboarding dedicado mora em /onboarding (fora do
// shell do app, pra carregar leve logo após o cadastro).
export const dynamic = "force-dynamic";

export default async function AppOnboardingPage({ searchParams }: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const q = ["plano", "replay", "lang"]
    .filter((k) => typeof params[k] === "string" && params[k])
    .map((k) => `${k}=${encodeURIComponent(params[k]!)}`)
    .join("&");
  redirect(`/onboarding${q ? `?${q}` : ""}`);
}
