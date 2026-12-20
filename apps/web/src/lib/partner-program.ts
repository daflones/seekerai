// Programa de parceiros (indicação com comissão recorrente).
// Fase atual: em construção — a "Área do parceiro" fica oculta no menu
// para clientes e aparece só para admins (prévia), marcada "Em breve".
// Quando o programa for lançado: troque PARTNER_AREA_PUBLIC para true
// (ou mova para app_settings, editável no painel admin).
export const PARTNER_AREA_PUBLIC = false;

/** Comissão padrão por indicação (fração do valor do plano, todo mês). */
export const PARTNER_DEFAULT_COMMISSION = 0.1;

export function partnerAreaVisible(isAdmin: boolean): boolean {
  return PARTNER_AREA_PUBLIC || isAdmin;
}
