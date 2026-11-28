"use client";

import { getMessages } from "@/lib/i18n/messages";
import type { Locale } from "@/lib/i18n/shared";
import { SearchPaywall } from "./search-paywall";

// Modal de upgrade/créditos — o mesmo painel da busca (título + 3 passos
// + planos e pacotes enfileirados com Cartão/PIX no próprio card). Abre
// quando qualquer ação falha por saldo: buscar de novo, gerar site,
// mensagem, imagem ou post. Pagou (PIX confirmado ou volta do checkout
// hospedado) → onPaid fecha e o chamador decide o que reexecutar.
export function UpgradeModal({ loc, title, sub, initialOpen = null, onClose, onPaid, beforeCheckout }: {
  loc: Locale;
  /** Título/sub do topo — padrão é a copy da busca ("falta o plano"). */
  title?: string;
  sub?: string;
  /** Card que já abre expandido — "plan:pro" quando veio da landing. */
  initialOpen?: string | null;
  onClose: () => void;
  onPaid: () => void;
  /** Roda antes de ir pro checkout hospedado — ex.: salvar a busca
      pendente pra retomar ao voltar do Stripe. */
  beforeCheckout?: () => void;
}) {
  const ts = getMessages(loc.lang).seek;
  return <div className="pix-overlay" role="dialog" aria-modal="true" aria-label={ts.tutT}
    onClick={onClose}>
    <section className="pix-panel pix-modal seek-upgrade" onClick={(e) => e.stopPropagation()}>
      <button type="button" className="pix-close" aria-label={ts.tutClose} onClick={onClose}>×</button>
      <div className="seek-tut seek-tut-offer">
        <p className="seek-tut-title">{title ?? ts.upT}</p>
        <p className="seek-tut-sub">{sub ?? ts.upS}</p>
        <p className="seek-tut-steps">{ts.tutT}</p>
        <ol>
          <li><span className="seek-tut-num">1</span><span>{ts.tutS1}</span></li>
          <li><span className="seek-tut-num">2</span><span>{ts.tutS2}</span></li>
          <li><span className="seek-tut-num">3</span><span>{ts.tutS3}</span></li>
        </ol>
        <SearchPaywall loc={loc} t={{ payHow: ts.payHow, buyNow: ts.buyNow }}
          initialOpen={initialOpen}
          beforeCheckout={() => beforeCheckout?.()}
          onPaid={() => { onClose(); onPaid(); }} />
      </div>
    </section>
  </div>;
}
