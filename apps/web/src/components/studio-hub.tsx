"use client";

// Hub do estúdio: abas Apps/Sites, Posts, Editor (picker por tipo de
// criação) e Criações (tudo que a pessoa gerou — antes era página
// própria no menu). `?tab=posts&post=<id>` abre um post salvo pra
// edição; `?tab=editor` abre o seletor de criações editáveis.
import { useState } from "react";
import { Clapperboard, ImagePlus, Paintbrush, Shapes } from "lucide-react";
import type { Messages } from "@/lib/i18n/messages";
import type { Lang, Locale } from "@/lib/i18n/shared";
import { StudioStudio } from "./studio-studio";
import { PostStudio } from "./post-studio";
import { StudioEditor } from "./studio-editor";
import { UserCreations } from "./user-creations";

type Tab = "apps" | "posts" | "editor" | "creations";
const TABS: Tab[] = ["apps", "posts", "editor", "creations"];

interface Props {
  t: Messages["studio"];
  leadT: Messages["lead"];
  creationsT: Messages["creationsPage"];
  lang: Lang;
  /** Locale completo (moeda/região) — o modal de oferta precisa. */
  loc: Locale;
  trial?: boolean;
  dailyActive?: boolean;
}

export function StudioHub({ t, leadT, creationsT, lang, loc, trial, dailyActive }: Props) {
  const [tab, setTab] = useState<Tab>(() => {
    if (typeof window === "undefined") return "apps";
    const p = new URLSearchParams(window.location.search).get("tab") ?? "";
    return TABS.includes(p as Tab) ? (p as Tab) : "apps";
  });

  // Vai pra aba Posts já com o post carregado no editor — a URL reflete
  // o estado pra link/recarregar funcionar.
  function openPostEditor(postId: string) {
    const url = `/app/criar?tab=posts&post=${postId}`;
    window.history.pushState({}, "", url);
    setTab("posts");
  }

  function pick(next: Tab) {
    if (next === tab) return;
    const url = next === "apps" ? "/app/criar" : `/app/criar?tab=${next}`;
    window.history.pushState({}, "", url);
    setTab(next);
  }

  return (
    <>
      <div className="studio-tabs">
        <button className={tab === "apps" ? "on" : ""} onClick={() => pick("apps")}>
          <Clapperboard size={14} /> {t.tabApps}
        </button>
        <button className={tab === "posts" ? "on" : ""} onClick={() => pick("posts")}>
          <ImagePlus size={14} /> {t.tabPosts}
        </button>
        <button className={tab === "editor" ? "on" : ""} onClick={() => pick("editor")}>
          <Paintbrush size={14} /> {t.tabEditor}
        </button>
        <button className={tab === "creations" ? "on" : ""} onClick={() => pick("creations")}>
          <Shapes size={14} /> {creationsT.title}
        </button>
      </div>
      {tab === "apps" && <StudioStudio t={t} lang={lang} loc={loc} trial={trial} dailyActive={dailyActive} />}
      {tab === "posts" && <PostStudio t={t} lt={leadT} lang={lang} loc={loc} trial={trial} dailyActive={dailyActive} />}
      {tab === "editor" && <StudioEditor t={t} onEditPost={openPostEditor} />}
      {tab === "creations" && <UserCreations t={creationsT} lang={lang} />}
    </>
  );
}
