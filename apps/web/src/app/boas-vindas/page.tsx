import { redirect } from "next/navigation";

// Rota antiga do quiz de boas-vindas — substituída pelo onboarding
// dedicado em /app/onboarding (welcome narrado + origem + tour).
export const dynamic = "force-dynamic";

export default async function BoasVindasPage({ searchParams }: {
  searchParams: Promise<{ plano?: string }>;
}) {
  const params = await searchParams;
  const plano = typeof params.plano === "string" && /^[a-z0-9-]{1,40}$/.test(params.plano) ? `?plano=${params.plano}` : "";
  redirect(`/app/onboarding${plano}`);
}
