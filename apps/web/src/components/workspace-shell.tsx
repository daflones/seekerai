"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { ChevronDown, ChevronRight, CircleDollarSign, Compass, Globe, HandCoins, Headset, Images, LayoutDashboard, LogOut, Menu, PanelLeftClose, PanelLeftOpen, ShieldCheck, Sparkles, UserRound, Users, X, Zap } from "lucide-react";
import { Brand } from "./brand";
import { CopilotDock } from "./copilot-dock";
import { NotificationBell } from "./notification-bell";
import { PwaManager } from "./pwa-manager";
import { LocaleSwitcher } from "./locale-switcher";
import { ThemeToggle } from "./theme-toggle";
import { getWorkspaceMessages } from "@/lib/i18n/workspace-messages";
import { partnerAreaVisible } from "@/lib/partner-program";
import type { Locale, Theme } from "@/lib/i18n/shared";
import type { Messages } from "@/lib/i18n/messages";

// One hover surface per navigation, independent from the selected route.
function followLink(e: React.PointerEvent<HTMLElement>) {
  if (e.pointerType === "touch") return;
  const nav = e.currentTarget;
  const item = (e.target as Element).closest<HTMLElement>("a,summary");
  if (!item || !nav.contains(item)) {
    nav.removeAttribute("data-follow");
    return;
  }
  const rect = item.getBoundingClientRect();
  const top = rect.top - nav.getBoundingClientRect().top + nav.scrollTop;
  nav.style.setProperty("--link-offset", `${top}px`);
  nav.style.setProperty("--link-height", `${rect.height}px`);
  nav.dataset.follow = "on";
}

type Props = { name: string; email: string; avatar?: string | null; admin: boolean; credits?: number | null; unread?: number; renewal?: { mode: "renew" | "first"; pct: number } | null; t: Messages["shell"]; locale?: Locale; theme: Theme; children: React.ReactNode };

export function WorkspaceShell({ name, email, avatar = null, admin, credits, unread = 0, renewal = null, t, locale, theme, children }: Props) {
  const pathname = usePathname();
  const params = useSearchParams();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  // A faixa de renovação na topbar encolhe ao rolar — fica sempre visível.
  // Histerese (entra >56, sai <14): sem ela o encolher da faixa encurta a
  // página, o scrollY cai sob o limiar e ela expande — loop que treme a barra.
  useEffect(() => {
    const onScroll = () => setScrolled(prev => window.scrollY > (prev ? 14 : 56));
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  // Qualquer página pode abrir o copiloto — ex.: "Pedir ajuda ao copiloto"
  // no builder de portfólio dispara seeker:open-copilot.
  useEffect(() => {
    const open = () => setCopilotOpen(true);
    window.addEventListener("seeker:open-copilot", open);
    return () => window.removeEventListener("seeker:open-copilot", open);
  }, []);
  const w = getWorkspaceMessages(locale?.lang ?? "pt");
  const initials = (name || email || "S").trim().split(/\s+/).map(word => word[0]).slice(0, 2).join("").toUpperCase();
  const studioTab = params.get("tab") || "apps";
  const nav = [
    { title: w.home, items: [{ href: "/app", label: t.dashboard, icon: LayoutDashboard, exact: true, badge: unread }] },
    { title: w.prospecting, items: [{ href: "/app/buscar", label: t.seek, icon: Compass }, { href: "/app/leads", label: t.leads, icon: Users }] },
    { title: w.creation, items: [{ href: "/app/criar", label: t.studio, icon: Sparkles, children: [
      { href: "/app/criar", label: w.sitesApps, tab: "apps" },
      { href: "/app/criar?tab=social", label: w.social, tab: "social" },
      { href: "/app/criar?tab=editor", label: w.editor, tab: "editor" },
      { href: "/app/criar?tab=creations", label: t.creations, tab: "creations" },
    ] }] },
    { title: w.presence, items: [{ href: "/app/portfolio", label: t.portfolio, icon: Images }, { href: "/app/dominios", label: t.domains, icon: Globe }] },
    { title: w.account, items: [{ href: "/app/planos", label: t.plans, icon: CircleDollarSign },
      // Área do parceiro: oculta para clientes até o programa de indicação lançar.
      ...(partnerAreaVisible(admin) ? [{ href: "/app/parceiro", label: locale?.lang === "pt" || !locale ? "Área do parceiro" : "Partner area", icon: HandCoins }] : []),
      { href: "/app/suporte", label: t.support, icon: Headset }] },
  ];
  const activeItem = nav.flatMap(group => group.items).find(item => ("exact" in item && item.exact) ? pathname === item.href : pathname === item.href || pathname.startsWith(item.href + "/"));
  const sidebar = (mobile = false) => <div className={`workspace-sidebar${mobile ? " is-mobile" : ""}`}>
    <div className="ws-brand"><Brand href="/app" />{mobile ? <Dialog.Close className="ws-icon-button" aria-label={w.closeMenu}><X size={18} /></Dialog.Close> : <button type="button" className="ws-icon-button ws-collapse" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? w.expand : w.collapse}>{collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}</button>}</div>
    <Link href="/app/buscar" className="ws-new-action" onClick={() => setMobileOpen(false)} title={w.searchNow}><Compass size={17} /><span>{w.searchNow}</span></Link>
    <nav aria-label={t.navAria} className="ws-navigation" onPointerOver={followLink} onPointerLeave={e => e.currentTarget.removeAttribute("data-follow")} onScroll={e => e.currentTarget.removeAttribute("data-follow")}>
      {nav.map(group => <section key={group.title} className="ws-nav-group"><h2>{group.title}</h2>{group.items.map(item => {
        const Icon = item.icon;
        const active = ("exact" in item && item.exact) ? pathname === item.href : pathname === item.href || pathname.startsWith(item.href + "/");
        return "children" in item && item.children && (!collapsed || mobile) ? <details className={`ws-submenu${active ? " is-active" : ""}`} key={item.href} open={active || undefined}>
          <summary><Icon size={18} /><span>{item.label}</span><ChevronDown size={15} /></summary>
          <div>{item.children.map(child => { const selected = active && studioTab === child.tab; return <Link href={child.href} key={child.href} onClick={() => setMobileOpen(false)} className={selected ? "active" : ""} aria-current={selected ? "page" : undefined}>{child.label}</Link>; })}</div>
        </details> : <Link href={item.href} key={item.href} onClick={() => setMobileOpen(false)} className={`ws-nav-link${active ? " active" : ""}`} aria-current={active ? "page" : undefined} title={collapsed && !mobile ? item.label : undefined}><Icon size={18} /><span>{item.label}</span>{"badge" in item && typeof item.badge === "number" && item.badge > 0 && <em className="ws-badge">{item.badge > 99 ? "99+" : item.badge}</em>}</Link>;
      })}</section>)}
    </nav>
    <div className="ws-sidebar-bottom">
      {credits !== undefined && <Link href="/app/planos#creditos" className="ws-credit-card" onClick={() => setMobileOpen(false)}><span><Zap size={16} /><span>{t.credits}</span></span><strong>{credits ?? "—"}<ChevronRight size={15} /></strong><small>{w.buyCredits}</small></Link>}
      <Link href="/app/conta" className="ws-profile" onClick={() => setMobileOpen(false)}><span className="shell-avatar">{avatar ? <img src={avatar} alt="" referrerPolicy="no-referrer" loading="lazy" decoding="async" /> : initials}</span><span><strong>{name || t.myAccount}</strong><small>{t.myAccount}</small></span><ChevronRight size={15} /></Link>
    </div>
  </div>;
  async function logout() {
    try { const response = await fetch("/api/auth/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }); if (response.ok) window.location.replace("/login"); } catch { /* Keep the account available on connection failure. */ }
  }
  return <div className={`shell shell-workspace workspace-v3${collapsed ? " ws-collapsed" : ""}`}>
    <aside className="ws-desktop-sidebar">{sidebar()}</aside>
    <div className="ws-main-column">
      <header className={`ws-topbar${renewal ? " has-renew" : ""}${scrolled ? " renew-mini" : ""}`}>
        <div className="ws-breadcrumb"><Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}><Dialog.Trigger className="ws-icon-button ws-mobile-trigger" aria-label={w.openMenu}><Menu size={20} /></Dialog.Trigger><Dialog.Portal><Dialog.Overlay className="ws-mobile-overlay" /><Dialog.Content className="workspace-drawer"><Dialog.Title className="sr-only">{t.navAria}</Dialog.Title><Dialog.Description className="sr-only">{w.workspace}</Dialog.Description>{sidebar(true)}</Dialog.Content></Dialog.Portal></Dialog.Root><span>{w.workspace}</span><ChevronRight size={13} /><strong>{activeItem?.label ?? t.dashboard}</strong></div>
        <div className="ws-topbar-tools"><button type="button" className={`ws-copilot-btn${copilotOpen ? " on" : ""}`} onClick={() => setCopilotOpen(!copilotOpen)} aria-pressed={copilotOpen}><Sparkles size={15} /><span>{w.copilotTitle}</span></button><NotificationBell lang={locale?.lang ?? "pt"} /><ThemeToggle theme={theme} /><details className="workspace-account" key={pathname} onKeyDown={event => { if (event.key === "Escape") { event.currentTarget.open = false; event.currentTarget.querySelector("summary")?.focus(); } }}><summary aria-label={t.myAccount}><span className="shell-avatar">{avatar ? <img src={avatar} alt="" referrerPolicy="no-referrer" loading="lazy" decoding="async" /> : initials}</span><ChevronDown size={13} /></summary><div className="workspace-account-popover"><div className="shell-user-meta"><strong>{name || t.myAccount}</strong><small>{email}</small></div>{locale && <LocaleSwitcher current={locale} />}{admin && <Link href="/admin" className="shell-admin-link"><ShieldCheck size={15} />{t.adminPanel}</Link>}{admin && <Link href="/onboarding?reset=1" className="shell-admin-link"><Compass size={15} />{t.redoOnboarding}</Link>}<Link href="/app/conta" className="shell-admin-link"><UserRound size={15} />{t.myAccount}</Link><Link href="/app/suporte" className="shell-admin-link"><Headset size={15} />{t.support}</Link><button type="button" onClick={() => void logout()} className="shell-logout"><LogOut size={15} />{t.logout}</button></div></details></div>
        {renewal && <Link href="/app/planos" className={`ws-topbar-renew${renewal.mode === "first" ? " is-first" : ""}`}>
          <span className="ws-renew-copy">
            <strong>{renewal.mode === "renew" ? t.planExpiredBanner : t.firstPlanBanner.replace("{pct}", String(renewal.pct))}</strong>
            <small>{renewal.mode === "renew"
              ? (renewal.pct > 0 ? t.planExpiredHint.replace("{pct}", String(renewal.pct)) : t.planExpiredHintFree)
              : t.firstPlanHint.replace("{pct}", String(renewal.pct))}</small>
          </span>
          <em className="ws-renew-cta">{renewal.mode === "renew" ? t.planRenewCta : t.firstPlanCta}<ChevronRight size={14} /></em>
        </Link>}
      </header>
      <main id="conteudo" className="shell-content ws-page" key={pathname}>{children}</main>
    </div>
    <CopilotDock open={copilotOpen} onClose={() => setCopilotOpen(false)} lang={locale?.lang ?? "pt"} />
    <PwaManager lang={locale?.lang ?? "pt"} />
  </div>;
}
