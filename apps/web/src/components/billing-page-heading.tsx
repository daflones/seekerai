import { Coins, Layers3, Wallet, Zap } from "lucide-react";
import { getBillingUiMessages } from "@/lib/i18n/billing-ui-messages";
import { getMessages } from "@/lib/i18n/messages";
import type { Lang } from "@/lib/i18n/shared";

export function BillingPageHeading({ lang, balance }: { lang: Lang; balance: number | null }) {
  const b = getBillingUiMessages(lang);
  return <>
    <header className="billing-page-heading">
      <div><span className="eyebrow">{b.pageEyebrow}</span><h1>{b.pageTitle}<span className="gradient-text">.</span></h1><p className="private-intro">{b.pageIntro}</p></div>
      <aside className="billing-wallet"><span className="billing-wallet-icon" aria-hidden="true"><Wallet size={22} /></span><div><span>{b.balance}</span><strong>{balance === null ? "—" : new Intl.NumberFormat(lang).format(balance)}<small>{getMessages(lang).plansPage.packCredits}</small></strong><p>{b.balanceHint}</p></div></aside>
    </header>
    <nav className="billing-shortcuts" aria-label={b.offerReady}>
      <a href="#assinaturas"><Layers3 size={20} aria-hidden="true" /><span><strong>{b.plans}</strong><small>{b.subscription}</small></span></a>
      <a href="#creditos"><Coins size={20} aria-hidden="true" /><span><strong>{b.packs}</strong><small>{b.oneOff}</small></span><Zap size={17} aria-hidden="true" /></a>
    </nav>
  </>;
}
