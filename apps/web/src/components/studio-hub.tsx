"use client";

// Hub do estúdio: abas Apps/Sites e Posts. `?tab=posts&post=<id>` abre
// direto um post salvo pra edição (link "Editar" do workspace do lead).
import { useState } from "react";
import { Clapperboard, ImagePlus } from "lucide-react";
import type { Messages } from "@/lib/i18n/messages";
import type { Lang } from "@/lib/i18n/shared";
import { StudioStudio } from "./studio-studio";
import { PostStudio } from "./post-studio";

interface Props {
  t: Messages["studio"];
  leadT: Messages["lead"];
  lang: Lang;
  trial?: boolean;
  dailyActive?: boolean;
}

export function StudioHub({ t, leadT, lang, trial, dailyActive }: Props) {
  const [tab, setTab] = useState<"apps" | "posts">(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("tab") === "posts"
      ? "posts" : "apps");

  return (
    <>
      <div className="studio-tabs">
        <button className={tab === "apps" ? "on" : ""} onClick={() => setTab("apps")}>
          <Clapperboard size={14} /> {t.tabApps}
        </button>
        <button className={tab === "posts" ? "on" : ""} onClick={() => setTab("posts")}>
          <ImagePlus size={14} /> {t.tabPosts}
        </button>
      </div>
      {tab === "apps"
        ? <StudioStudio t={t} lang={lang} trial={trial} dailyActive={dailyActive} />
        : <PostStudio t={t} lt={leadT} lang={lang} />}
    </>
  );
}
