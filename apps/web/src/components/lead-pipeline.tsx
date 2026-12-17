"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowDownUp, ArrowUpRight, Check, ChevronDown, ChevronLeft, ChevronRight, CircleDollarSign, Globe, GripVertical, Images, Instagram, Kanban, LayoutGrid, MapPin, Palette, Phone, Search, SlidersHorizontal, Star, Users, Workflow, X } from "lucide-react";
import { igHandle, igUrl, LEAD_STATUS, placeImageSrc, TOUR_DEMO_LEAD_ID, type LeadRow } from "@/lib/app-client";
import { formatMoney, type Currency, type Lang } from "@/lib/i18n/shared";
import { crmMessages } from "@/lib/i18n/crm-messages";
import { getMessages } from "@/lib/i18n/messages";
import type { Inventory } from "@/lib/lead-inventory";
import { usePipelineDrag } from "./use-pipeline-drag";

type Stage = LeadRow["status"];
type LeadProps = { lead: LeadRow; inventory?: Inventory; lang: Lang; generated: boolean };
const color: Record<Stage, string> = {
  novo: "violet-light", contatado: "info", respondeu: "cyan", proposta: "warn2", ganho: "ok", perdido: "danger",
};

export function LeadAssets({ lead, inventory, lang, generated }: LeadProps) {
  const m = crmMessages[lang];
  const pages = inventory?.sites;
  const posts = inventory?.posts;
  const hasSite = !!(pages?.length || generated);
  const brand = inventory?.kit;
  const kit = brand === "aprovado" ? m.approved : brand === "rascunho" ? m.draft : brand === "none" ? m.missing : "—";
  const social = inventory?.workspace ? `/app/criar?tab=social&space=${inventory.workspace}` : null;
  const made = pages?.length || (generated ? 1 : pages?.length ?? "—");
  const postTarget = social && !inventory?.studioPosts ? social : `/app/leads/${lead.id}`;
  const site = pages?.[0];
  return <div className="crm-assets">
    <Link prefetch={false} href={site?.publicado && pages?.length === 1 ? `/site/${site.slug}` : `/app/leads/${lead.id}`}
      title={`${m.sites}: ${made}`} aria-label={`${m.sites}: ${made}`} data-ready={hasSite}>
      <Globe />{getMessages(lang).leadsPage.actSite} <b>{made}</b>
    </Link>
    <Link prefetch={false} href={postTarget} data-ready={!!posts} title={`${m.posts}: ${posts ?? "—"}`} aria-label={`${m.posts}: ${posts ?? "—"}`}>
      <Images />Posts <b>{posts ?? "—"}</b>
    </Link>
    <Link prefetch={false} href={social ?? `/app/leads/${lead.id}`} title={`Brand Kit: ${kit}`}
      aria-label={`Brand Kit: ${kit}`} data-ready={brand === "aprovado"} data-draft={brand === "rascunho"}>
      <Palette />Kit {brand === "aprovado" ? <Check /> : <b>{brand === "rascunho" ? "◷" : brand === "none" ? "0" : "—"}</b>}
    </Link>
  </div>;
}

export function LeadDetails({ lead, inventory, lang, generated }: LeadProps) {
  const m = crmMessages[lang];
  const samples = [
    ...(inventory?.covers ?? []).map(src => ({ src, href: `/app/criar?tab=social&space=${inventory?.workspace}` })),
    ...(inventory?.postIds ?? []).map(id => ({ src: `/api/criacoes/thumb?id=${id}`, href: `/app/criar?tab=posts&post=${id}` })),
  ];
  return <div className="crm-record">
    <LeadAssets lead={lead} inventory={inventory} generated={generated} lang={lang} />
    {!!samples.length && <div className="crm-album">
      {samples.map(({ src, href }, index) => <Link key={src + index} href={href} prefetch={false}
        aria-label={`${m.studio} · ${lead.nome} · ${index + 1}`}>
        <Images size={17} />
        {/* eslint-disable-next-line @next/next/no-img-element -- First slide from Social or the authenticated thumbnail endpoint. */}
        <img loading="lazy" src={src} alt="" onError={event => { event.currentTarget.hidden = true; }} />
      </Link>)}
    </div>}
    {inventory?.sites?.map(site => <Link key={site.slug} href={site.publicado ? `/site/${site.slug}` : `/app/sites/${site.slug}/editar`}>
      <Globe size={14} />{site.nome || site.slug}<ArrowUpRight size={13} />
    </Link>)}
    {inventory?.workspace && <Link href={`/app/criar?tab=social&space=${inventory.workspace}`}>
      <Palette size={14} />Brand Kit · {inventory.kit === "aprovado" ? m.approved : inventory.kit === "rascunho" ? m.draft : m.missing} <ArrowUpRight size={13} />
    </Link>}
    {lead.notas && <p><strong>{m.notes}</strong> · {lead.notas}</p>}
  </div>;
}

type Props = {
  lang: Lang; currency: Currency; leads: LeadRow[]; inventory: Record<string, Inventory>;
  generated: (id: string) => boolean; busy: boolean; choose: (lead: LeadRow, stage: Stage) => void;
  inspect: (lead: LeadRow) => void;
};

export function Pipeline({ lang, currency, leads, inventory, generated, busy, choose, inspect }: Props) {
  const t = getMessages(lang).leadsPage;
  const m = crmMessages[lang];
  const drag = usePipelineDrag(choose);
  const reduced = useReducedMotion();
  const [limits, setLimits] = useState<Record<string, number>>({});
  const [selected, setSelected] = useState<Stage>("novo");
  function jump(stage: Stage) {
    const node = drag.rail.current?.querySelector<HTMLElement>(`[data-lane="${stage}"]`);
    if (node) drag.rail.current?.scrollTo({ left: node.offsetLeft, behavior: reduced ? "instant" : "smooth" });
    setSelected(stage);
  }
  const columns = LEAD_STATUS.map(([stage]) => ({ stage, rows: leads.filter(l => l.status === stage) }));
  return <>
    <div className="crm-lane-tools">
      <div role="group" aria-label={m.stages} className="crm-shortcuts">
        {columns.map(({ stage, rows }) => <button type="button" key={stage} onClick={() => jump(stage)}
          aria-pressed={selected === stage}>
          <i style={{ background: `var(--${color[stage]})` }} />{t.status[stage]} <b>{rows.length}</b>
        </button>)}
      </div>
      <div className="crm-arrows">
        {[-1, 1].map(delta => <button type="button" key={delta} aria-label={delta < 0 ? t.prev : t.next}
          onClick={() => drag.rail.current?.scrollBy({ left: delta * ((drag.rail.current.firstElementChild?.clientWidth ?? 290) + 14), behavior: reduced ? "instant" : "smooth" })}>
          {delta < 0 ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
        </button>)}
      </div>
    </div>
    <div ref={drag.rail} className="crm-track" data-drag={!!drag.moving}
      onScroll={e => {
        const el = e.currentTarget;
        if (Math.abs(el.scrollLeft + el.clientWidth - el.scrollWidth) < 2) {
          setSelected(prev => {
            const dest = el.querySelector<HTMLElement>(`[data-lane="${prev}"]`);
            return dest && dest.offsetLeft >= el.scrollLeft - 1 ? prev : "perdido";
          });
          return;
        }
        const lane = Math.round(el.scrollLeft / ((el.firstElementChild?.clientWidth ?? 290) + 14));
        setSelected(columns[lane]?.stage ?? "novo");
      }}>
      {columns.map(({ stage, rows }) => {
        const limit = limits[stage] ?? 12;
        return <section className="crm-lane" key={stage} data-lane={stage} data-over={drag.over === stage}
          style={{ "--stage": `var(--${color[stage]})` } as React.CSSProperties}>
          <header><i /><h2>{t.status[stage]}</h2><b>{rows.length}</b></header>
          <div className="crm-stack">
            {rows.slice(0, limit).map(lead => {
              const isDemo = lead.id === TOUR_DEMO_LEAD_ID;
              const image = placeImageSrc(lead.imagem);
              const url = igUrl(lead.instagram);
              const address = [lead.endereco, lead.cidade, lead.uf].filter(Boolean).join(" · ");
              return <motion.article layout={reduced ? false : "position"} key={lead.id}
                transition={{ type: "spring", stiffness: 430, damping: 36 }}
                className="crm-ticket" data-lifted={drag.moving?.id === lead.id} data-demo={isDemo || undefined}
                {...(!busy && !isDemo && drag.handle(lead))}>
                <div className="crm-ticket-top">
                  <span className="crm-photo" style={image ? { backgroundImage: `url(${JSON.stringify(image)})` } : undefined}>{!image && lead.nome.slice(0, 1)}</span>
                  <div><button type="button" className="crm-title" onClick={() => !isDemo && inspect(lead)}>{lead.nome}</button>
                    <small>{lead.categoria}{lead.avaliacao != null && <span><Star size={11} />{lead.avaliacao.toFixed(1)}</span>}</small>
                  </div>
                  <span aria-hidden="true" className="crm-grip" title={m.hint}><GripVertical size={18} /></span>
                </div>
                {address && <span className="crm-field" title={address}><MapPin /><span>{address}</span></span>}
                {lead.telefone && <a className="crm-field" href={`tel:${lead.telefone.replace(/[^\d+]/g, "")}`}><Phone /><span>{lead.telefone}</span>
                  {lead.whatsapp === "sim" && <i>WhatsApp</i>}</a>}
                {url && <a className="crm-field" href={url} target="_blank" rel="noopener noreferrer"><Instagram /><span>@{igHandle(lead.instagram)}</span><ArrowUpRight /></a>}
                <LeadAssets lang={lang} lead={lead} inventory={inventory[lead.id]} generated={generated(lead.id)} />
                {stage === "ganho" && lead.valor_fechado != null && <strong className="crm-amount">{formatMoney(Math.round(lead.valor_fechado * 100), currency, lang)}</strong>}
                <footer>
                  <label><select aria-label={`${lead.nome}: ${m.move}`} disabled={busy || isDemo} value={stage}
                    onChange={e => choose(lead, e.target.value as Stage)}>
                    {columns.map(col => <option key={col.stage} value={col.stage}>{t.status[col.stage]}</option>)}
                  </select><ChevronDown size={13} /></label>
                  <button type="button" onClick={() => !isDemo && inspect(lead)}>{m.details}<ArrowUpRight size={13} /></button>
                </footer>
              </motion.article>;
            })}
            {!rows.length && <div className="crm-empty">{drag.moving ? m.drop : t.noneHere}</div>}
            {rows.length > limit && <button type="button" className="crm-more" onClick={() => setLimits(prev => ({ ...prev, [stage]: limit + 12 }))}>{m.more} ({rows.length - limit})</button>}
          </div>
        </section>;
      })}
    </div>
    <small className="crm-hint"><GripVertical size={14} />{m.hint}</small>
    {drag.moving && createPortal(<div ref={drag.ghost} className="crm-ghost" aria-hidden="true">
      <div><strong>{drag.moving.nome}</strong><span>{drag.over ? t.status[drag.over] : m.move}</span></div>
    </div>, document.body)}
  </>;
}

export function CrmTools({ lang, currency, leads, board, setBoard, query, update }: {
  lang: Lang; currency: Currency; leads: LeadRow[]; board: boolean; setBoard: (v: boolean) => void;
  query: { search: string; assets: string; sort: string }; update: (patch: Partial<typeof query>) => void;
}) {
  const m = crmMessages[lang];
  const t = getMessages(lang).leadsPage;
  const won = leads.filter(lead => lead.status === "ganho");
  const revenue = won.reduce((acc, lead) => acc + Math.round((lead.valor_fechado ?? 0) * 100), 0);
  const stats = [
    { label: t.title, value: leads.length, icon: Users },
    { label: m.active, value: leads.filter(l => ["contatado", "respondeu", "proposta"].includes(l.status)).length, icon: Workflow },
    { label: t.status.ganho, value: won.length, icon: Check },
    { label: m.revenue, value: formatMoney(revenue, currency, lang), icon: CircleDollarSign },
  ];
  return <>
    <div className="crm-summary">
      {stats.map(({ label, value, icon: Icon }) => <div key={label}>
        <span><Icon size={15} />{label}</span><strong>{value}</strong>
      </div>)}
    </div>
    <div className="crm-tools">
      <label className="crm-search"><Search size={16} /><input type="search" aria-label={m.search} placeholder={m.search} value={query.search} onChange={e => update({ search: e.target.value })} />
        {query.search && <button type="button" aria-label={m.close} onClick={() => update({ search: "" })}><X size={15} /></button>}
      </label>
      <label><SlidersHorizontal size={15} /><select value={query.assets} aria-label={m.creations} onChange={e => update({ assets: e.target.value })}>
        {(["materials", "withSite", "noSite", "withPosts", "withKit", "noKit"] as const).map(k => <option key={k} value={k}>{m[k]}</option>)}
      </select><ChevronDown size={14} /></label>
      <label><ArrowDownUp size={15} /><select value={query.sort} aria-label={m.recent} onChange={e => update({ sort: e.target.value })}>
        {(["recent", "rating", "name"] as const).map(k => <option key={k} value={k}>{m[k]}</option>)}
      </select><ChevronDown size={14} /></label>
      <div role="group" className="crm-tabs" aria-label={t.title}>
        <button type="button" aria-pressed={board} onClick={() => setBoard(true)}><Kanban size={16} />{m.board}</button>
        <button type="button" aria-pressed={!board} onClick={() => setBoard(false)}><LayoutGrid size={15} />{m.cards}</button>
      </div>
    </div>
  </>;
}
