// Evento que sincroniza a remoção de notificações entre o sino da
// topbar e os avisos da dashboard — apagar em um some do outro na hora.
export const NOTIF_DISMISSED = "seeker:notif-dismissed";

export function emitNotifDismissed(id: string) {
  window.dispatchEvent(new CustomEvent(NOTIF_DISMISSED, { detail: { id } }));
}

export function onNotifDismissed(cb: (id: string) => void) {
  const h = (e: Event) => cb((e as CustomEvent<{ id: string }>).detail.id);
  window.addEventListener(NOTIF_DISMISSED, h);
  return () => window.removeEventListener(NOTIF_DISMISSED, h);
}
