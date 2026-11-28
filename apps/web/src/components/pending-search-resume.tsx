"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Config da busca que a pessoa montou antes de sair pro checkout — gravada
// quando ela toca num plano/pacote no modal do radar. Voltando do provedor
// de pagamento (Stripe/MP → /app?checkout=…), a página de busca retoma
// a pesquisa sozinha com esses parâmetros.
export const PENDING_SEARCH_KEY = "seekerai_pending_search_v1";

export interface PendingSearch {
  service?: string;
  niche?: string;
  city?: string;
  refine?: string;
}

export function readPendingSearch(): PendingSearch | null {
  try {
    const raw = sessionStorage.getItem(PENDING_SEARCH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingSearch | null;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch { return null; }
}

export function writePendingSearch(p: PendingSearch) {
  try { sessionStorage.setItem(PENDING_SEARCH_KEY, JSON.stringify(p)); } catch { /* quota */ }
}

export function clearPendingSearch() {
  try { sessionStorage.removeItem(PENDING_SEARCH_KEY); } catch { /* ignora */ }
}

// Retorno do checkout hospedado: Stripe/MP caem em /app?checkout=sucesso
// (plano) ou ?checkout=creditos (pacote). Se havia busca pendente, vai direto
// pro radar — lá o ?checkout=1 retoma a pesquisa configurada.
export function PendingSearchResume({ checkout }: { checkout?: string }) {
  const router = useRouter();
  useEffect(() => {
    if (checkout !== "sucesso" && checkout !== "creditos") return;
    if (readPendingSearch()) router.replace("/app/buscar?checkout=1");
  }, [checkout, router]);
  return null;
}
