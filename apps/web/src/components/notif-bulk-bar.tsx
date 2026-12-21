"use client";

// Barra de "limpar / selecionar" das notificações — a mesma no sino da
// topbar e nos avisos da dashboard. "Limpar todas" pede um segundo clique
// de confirmação (apagar é de vez).
import { useState } from "react";
import { CheckSquare, ListChecks, Square, Trash2, X } from "lucide-react";
import type { NotifLabels } from "@/lib/notif-labels";

export function NotifBulkBar({ l, selecting, picked, total, onSelecting, onPickAll, onDeletePicked, onClearAll }: {
  l: NotifLabels;
  selecting: boolean;
  picked: number;
  total: number;
  onSelecting: (on: boolean) => void;
  onPickAll: () => void;
  onDeletePicked: () => void;
  onClearAll: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  if (!total) return null;

  if (confirming) {
    return <div className="notif-bulk is-confirm" role="group">
      <span>{l.confirmAll}</span>
      <button type="button" className="notif-bulk-btn is-danger" onClick={() => { setConfirming(false); onClearAll(); }}>
        <Trash2 size={12} /> {l.yes}
      </button>
      <button type="button" className="notif-bulk-btn" onClick={() => setConfirming(false)}>{l.no}</button>
    </div>;
  }

  if (selecting) {
    const allPicked = picked === total;
    return <div className="notif-bulk" role="group">
      <button type="button" className="notif-bulk-btn" onClick={onPickAll} aria-pressed={allPicked}>
        {allPicked ? <CheckSquare size={12} /> : <Square size={12} />} {l.selectAll}
      </button>
      <button type="button" className="notif-bulk-btn is-danger notif-bulk-push" disabled={!picked} onClick={onDeletePicked}>
        <Trash2 size={12} /> {l.delSel}{picked ? ` (${picked})` : ""}
      </button>
      <button type="button" className="notif-bulk-btn" onClick={() => onSelecting(false)}>
        <X size={12} /> {l.cancel}
      </button>
    </div>;
  }

  return <div className="notif-bulk" role="group">
    <button type="button" className="notif-bulk-btn" onClick={() => onSelecting(true)}>
      <ListChecks size={12} /> {l.select}
    </button>
    <button type="button" className="notif-bulk-btn is-danger" onClick={() => setConfirming(true)}>
      <Trash2 size={12} /> {l.clearAll}
    </button>
  </div>;
}
