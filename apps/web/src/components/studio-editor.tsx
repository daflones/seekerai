"use client";

// Aba "Editor" do estúdio: lista o que dá pra editar — sites dos leads
// e apps publicados no editor visual (GrapesJS), apps não publicados no
// mesmo editor via /app/apps/<id>/editar e posts no editor de imagens.
import { useCallback, useEffect, useState } from "react";
import { Globe, Instagram, Loader2, Monitor, Paintbrush, Smartphone } from "lucide-react";
import type { Messages } from "@/lib/i18n/messages";
import type { CreationItem } from "@/app/api/criacoes/route";

type T = Messages["studio"];

interface ListResponse { items: CreationItem[] }

export function StudioEditor({ t, onEditPost }: { t: T; onEditPost: (postId: string) => void }) {
  const [items, setItems] = useState<CreationItem[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/criacoes?type=all&size=24");
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof json.error === "string" ? json.error : `Erro ${res.status}`);
      setItems((json as ListResponse).items);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.failed);
    }
  }, [t.failed]);

  useEffect(() => { void load(); }, [load]);

  if (error) return <p className="private-intro">{error}</p>;
  if (!items) return <p className="private-intro"><Loader2 size={16} className="spin" /></p>;

  const sites = items.filter((i) => i.kind === "site");
  const apps = items.filter((i) => i.kind === "app" && i.status === "done");
  const posts = items.filter((i) => i.kind === "image" && i.sub === "post");

  const row = (icon: React.ReactNode, title: string, meta: string, action: React.ReactNode, key: string) => (
    <div key={key} className="sed-row">
      <span className="sed-ic">{icon}</span>
      <span className="sed-txt"><strong>{title || "—"}</strong>{meta && <small>{meta}</small>}</span>
      {action}
    </div>
  );

  const editBtn = (href: string) => (
    <a className="cre-btn sed-edit" href={href}><Paintbrush size={13} />{t.edEdit}</a>
  );

  return (
    <div className="sed">
      <p className="private-intro">{t.edHint}</p>

      <section className="sed-group">
        <h3><Globe size={15} />{t.edSites}</h3>
        {sites.length === 0 && <p className="sed-empty">{t.edEmpty}</p>}
        {sites.map((i) => row(
          <Globe size={16} key="g" />, i.title, i.siteSlug ? `/site/${i.siteSlug}` : (i.leadName ?? ""),
          i.siteSlug ? editBtn(`/app/sites/${i.siteSlug}/editar`)
            : <a className="cre-btn" href={`/app/leads/${i.leadId}`}>{t.edOpen}</a>,
          `s-${i.id}`,
        ))}
      </section>

      <section className="sed-group">
        <h3><Monitor size={15} />{t.edApps}</h3>
        {apps.length === 0 && <p className="sed-empty">{t.edEmpty}</p>}
        {apps.map((i) => row(
          i.sub === "app_mobile" ? <Smartphone size={16} key="m" /> : <Monitor size={16} key="w" />,
          i.title, i.siteSlug ? `/site/${i.siteSlug}` : t.edUnpublished,
          editBtn(`/app/apps/${i.id}/editar`),
          `a-${i.id}`,
        ))}
      </section>

      <section className="sed-group">
        <h3><Instagram size={15} />{t.edPosts}</h3>
        {posts.length === 0 && <p className="sed-empty">{t.edEmpty}</p>}
        {posts.map((i) => row(
          <Instagram size={16} key="p" />, i.title || "Post", i.leadName ?? "",
          <button type="button" className="cre-btn sed-edit" onClick={() => onEditPost(i.id)}>
            <Paintbrush size={13} />{t.edEdit}
          </button>,
          `p-${i.id}`,
        ))}
      </section>
    </div>
  );
}
