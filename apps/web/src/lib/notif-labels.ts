import type { Lang } from "@/lib/i18n/shared";

// Textos de "limpar / selecionar" das notificações (sino e dashboard).
const L = {
  pt: { select: "Selecionar", cancel: "Cancelar", clearAll: "Limpar todas", confirmAll: "Apagar todas?", yes: "Sim, apagar", no: "Não", selectAll: "Marcar todas", delSel: "Excluir" },
  en: { select: "Select", cancel: "Cancel", clearAll: "Clear all", confirmAll: "Delete all?", yes: "Yes, delete", no: "No", selectAll: "Select all", delSel: "Delete" },
  es: { select: "Seleccionar", cancel: "Cancelar", clearAll: "Borrar todas", confirmAll: "¿Borrar todas?", yes: "Sí, borrar", no: "No", selectAll: "Marcar todas", delSel: "Eliminar" },
  fr: { select: "Sélectionner", cancel: "Annuler", clearAll: "Tout effacer", confirmAll: "Tout supprimer ?", yes: "Oui, supprimer", no: "Non", selectAll: "Tout cocher", delSel: "Supprimer" },
  de: { select: "Auswählen", cancel: "Abbrechen", clearAll: "Alle löschen", confirmAll: "Alle löschen?", yes: "Ja, löschen", no: "Nein", selectAll: "Alle markieren", delSel: "Löschen" },
  it: { select: "Seleziona", cancel: "Annulla", clearAll: "Cancella tutte", confirmAll: "Eliminare tutte?", yes: "Sì, elimina", no: "No", selectAll: "Seleziona tutte", delSel: "Elimina" },
} satisfies Record<Lang, Record<string, string>>;

export type NotifLabels = (typeof L)["pt"];
export function notifLabels(lang: Lang): NotifLabels {
  return L[lang] ?? L.pt;
}
