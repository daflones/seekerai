"use client";

/* Elementos novos compartilhados pelos temas de site — prova social
   (StatsBand), feed real do Instagram (IgFeedStrip) e CTA flutuante
   (StickyCta). Tudo CSS puro (scroll-driven animations + scroll-snap)
   pra funcionar no doc estático capturado pelo editor; `data-bk-open`
   é religado pelo site-runtime.js. `ns` = "bshop" | "bbeauty". */

import { Instagram, MessageCircle, Star } from "lucide-react";
import type { SiteConfig } from "@/lib/sites";
import { igHandle, igUrl } from "@/lib/app-client";
import type { SiteStrings } from "./site-i18n";

const compact = (locale: string) =>
  new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 });

/* Faixa de prova social logo após o hero — nota do Google, avaliações,
   seguidores e posts do Instagram (números reais raspados na busca). */
export function StatsBand({ cfg, ns, S, locale }: {
  cfg: SiteConfig; ns: string; S: SiteStrings; locale: string;
}) {
  const fmt = compact(locale);
  const items: { n: string; label: string; star?: boolean }[] = [];
  const av = cfg.avaliacoes;
  if (av?.nota) {
    items.push({ n: av.nota.toFixed(1), label: `${av.total ?? ""} ${av.fonte ?? "Google"}`.trim(), star: true });
  }
  const soc = cfg.social;
  if (soc?.seguidores) items.push({ n: fmt.format(soc.seguidores), label: S.statsSeguidores });
  if (soc?.posts) items.push({ n: fmt.format(soc.posts), label: S.statsPosts });
  if (items.length < 2) return null;
  return (
    <div className={`${ns}-stats`}>
      <div className={`${ns}-stats-row`}>
        {items.map((it, i) => (
          <div key={i} className={`${ns}-stat`}>
            <strong>
              {it.star && <Star size={17} fill="currentColor" />}
              {it.n}
            </strong>
            <small>{it.label}</small>
          </div>
        ))}
      </div>
    </div>
  );
}

/* "No Instagram" — strip horizontal com as fotos reais do perfil,
   cada uma linkando pro Instagram do lugar. O feed já vem re-hospedado
   (WebP) pelo pipeline; aqui vira vitrine social, não galeria. */
export function IgFeedStrip({ cfg, ns, S }: { cfg: SiteConfig; ns: string; S: SiteStrings }) {
  const feed = (cfg.igFeed ?? []).slice(0, 10);
  const handle = cfg.social?.handle ?? igHandle(cfg.contato.instagram);
  const url = igUrl(cfg.contato.instagram) ?? (handle ? `https://instagram.com/${handle}` : null);
  if (feed.length < 3 || !url) return null;
  return (
    <section className={`${ns}-ig`}>
      <div className={`${ns}-ig-head`}>
        <span className={`${ns}-eyebrow`}><Instagram size={12} /> {S.igEyebrow}</span>
        <a className={`${ns}-ig-follow`} href={url} target="_blank" rel="noopener">
          {handle ? S.sigaIg(handle) : "Instagram"}
        </a>
      </div>
      <div className={`${ns}-ig-track`}>
        {feed.map((src, i) => (
          <a key={i} className={`${ns}-ig-thumb`} href={url} target="_blank" rel="noopener"
            aria-label={handle ? S.sigaIg(handle) : "Instagram"}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" loading="lazy" decoding="async" />
            <span className={`${ns}-ig-ico`}><Instagram size={16} /></span>
          </a>
        ))}
      </div>
    </section>
  );
}

/* CTA flutuante — pill fixo que aparece depois de rolar o hero via
   scroll-driven animation (CSS). Com agendamento ativo abre o wizard
   (data-bk-open funciona no doc estático); sem horários cai no WhatsApp. */
export function StickyCta({ ns, label, waNumber, onBook }: {
  ns: string; label: string; waNumber?: string | null; onBook?: () => void;
}) {
  if (onBook) {
    return (
      <button type="button" className={`${ns}-stickycta`} data-bk-open="" onClick={onBook}>
        {label}
      </button>
    );
  }
  if (!waNumber) return null;
  return (
    <a className={`${ns}-stickycta`} href={`https://wa.me/${waNumber}`} target="_blank" rel="noopener">
      <MessageCircle size={14} /> {label}
    </a>
  );
}
