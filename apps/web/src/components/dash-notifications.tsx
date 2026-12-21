"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowUpRight, Bell, CheckCheck, Globe, LifeBuoy, Sparkles, X, Zap } from "lucide-react";
import { deleteNotifs, dropDismissed, emitNotifDismissed, onNotifDismissed, type DismissedIds } from "@/lib/notif-events";
import { notifLabels } from "@/lib/notif-labels";
import type { Lang } from "@/lib/i18n/shared";
import { NotifBulkBar } from "./notif-bulk-bar";

export interface DashNotif {
  id: string;
  tipo: string;
  titulo: string;
  corpo: string | null;
  lida: boolean;
}

// Avisos do app na dashboard — chamado respondido, chat do admin,
// domínio/plano vencendo. Clicar marca como lida e leva ao destino;
// o X apaga de vez (some do sino também, via evento compartilhado).
const ICONS: Record<string, typeof Bell> = {
  chamado_respondido: LifeBuoy,
  chat_admin: LifeBuoy,
  admin_aviso: Sparkles,
  dominio: Globe,
  dominio_expirado: Globe,
  plano_expirado: Zap,
};
const LINKS: Record<string, string> = {
  chamado_respondido: "/app/suporte",
  chat_admin: "/app/suporte",
  admin_aviso: "/app",
  dominio: "/app/dominios",
  dominio_expirado: "/app/dominios",
  plano_expirado: "/app/planos",
};

export function DashNotifications({ items, title, markAll, del, lang = "pt" }: {
  items: DashNotif[];
  title: string;
  markAll: string;
  del: string;
  lang?: Lang;
}) {
  const router = useRouter();
  const nl = notifLabels(lang);
  const [list, setList] = useState(items);
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const unread = list.filter((n) => !n.lida);

  // Apagou no sino (ou outra aba do app) → some aqui na hora.
  useEffect(() => onNotifDismissed((ids) => {
    setList((l) => dropDismissed(l, ids));
  }), []);

  async function markRead(ids: string[]) {
    if (!ids.length) return;
    setList((l) => l.map((n) => (ids.includes(n.id) ? { ...n, lida: true } : n)));
    await fetch("/api/domains/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    }).catch(() => {});
  }

  // Apaga um, vários (selecionados) ou todos — some do sino também.
  async function remove(ids: DismissedIds) {
    setList((l) => dropDismissed(l, ids));
    setPicked(new Set());
    setSelecting(false);
    emitNotifDismissed(ids);
    if (!await deleteNotifs(ids)) router.refresh();
  }

  function togglePick(id: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  if (!list.length) return null;

  return (
    <section className="dash-notifs" aria-label={title}>
      <div className="dash-notifs-head">
        <h2><Bell size={14} /> {title}{unread.length > 0 && <em className="dash-notifs-count">{unread.length}</em>}</h2>
        <div className="dash-notifs-actions">
          {unread.length > 0 && !selecting && (
            <button type="button" className="text-link" onClick={() => void markRead(unread.map((n) => n.id))}>
              <CheckCheck size={13} /> {markAll}
            </button>
          )}
          <NotifBulkBar l={nl} selecting={selecting} picked={picked.size} total={list.length}
            onSelecting={(on) => { setSelecting(on); setPicked(new Set()); }}
            onPickAll={() => setPicked((p) => p.size === list.length ? new Set() : new Set(list.map((n) => n.id)))}
            onDeletePicked={() => void remove([...picked])}
            onClearAll={() => void remove("all")} />
        </div>
      </div>
      <ul>
        {list.map((n) => {
          const Icon = ICONS[n.tipo] ?? Bell;
          const href = LINKS[n.tipo] ?? "/app";
          return (
            <li key={n.id} className={`${n.lida ? "" : "is-unread"}${selecting ? " is-selecting" : ""}${picked.has(n.id) ? " is-picked" : ""}`}>
              {selecting && <input type="checkbox" className="notif-pick" checked={picked.has(n.id)}
                aria-label={n.titulo} onChange={() => togglePick(n.id)} />}
              <Link href={href} onClick={(e) => {
                if (selecting) { e.preventDefault(); togglePick(n.id); return; }
                if (!n.lida) void markRead([n.id]);
                router.refresh();
              }}>
                <Icon size={15} className="dash-notif-icon" />
                <span className="dash-notif-body">
                  <strong>{n.titulo}</strong>
                  {n.corpo && <small>{n.corpo}</small>}
                </span>
                <ArrowUpRight size={14} />
              </Link>
              {!selecting && <button type="button" className="dash-notif-del" title={del} aria-label={del}
                onClick={() => void remove([n.id])}>
                <X size={13} />
              </button>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
