// Evento que sincroniza a remoção de notificações entre o sino da
// topbar e os avisos da dashboard — apagar em um some do outro na hora.
// "all" = o usuário limpou todas.
export const NOTIF_DISMISSED = "seeker:notif-dismissed";

export type DismissedIds = string[] | "all";

export function emitNotifDismissed(ids: string | DismissedIds) {
  const detail = { ids: typeof ids === "string" && ids !== "all" ? [ids] : ids };
  window.dispatchEvent(new CustomEvent(NOTIF_DISMISSED, { detail }));
}

export function onNotifDismissed(cb: (ids: DismissedIds) => void) {
  const h = (e: Event) => cb((e as CustomEvent<{ ids: DismissedIds }>).detail.ids);
  window.addEventListener(NOTIF_DISMISSED, h);
  return () => window.removeEventListener(NOTIF_DISMISSED, h);
}

// Remove do servidor: um, vários ou todos.
export async function deleteNotifs(ids: DismissedIds): Promise<boolean> {
  try {
    const res = await fetch("/api/notifications", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(ids === "all" ? { all: true } : { ids }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function dropDismissed<T extends { id: string }>(list: T[], ids: DismissedIds): T[] {
  if (ids === "all") return [];
  const gone = new Set(ids);
  return list.filter((x) => !gone.has(x.id));
}
