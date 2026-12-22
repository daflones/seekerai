// Moeda do país pesquisado. Diferente de `Currency` (i18n/shared), que só
// tem as 4 moedas em que o checkout cobra: aqui é a moeda do lugar onde o
// cliente final está — vale para estimativas ("Dinheiro em jogo") e exemplos.
//
// Cada linha: moeda → [valor sugerido por venda, países]. O sugerido
// equivale a ~R$ 700 arredondado (taxas de dez/2026, tabela consular do
// GOV.UK) e a pessoa pode editar na tela. País fora da lista usa USD.
import { dateTag, type Lang } from "../i18n/shared";

const TABLE: Record<string, [number, string]> = {
  BRL: [700, "BR"],
  USD: [120, "US"],
  AED: [500, "AE"],
  AFN: [8000, "AF"],
  ALL: [10000, "AL"],
  AMD: [50000, "AM"],
  AOA: [120000, "AO"],
  ARS: [200000, "AR"],
  AUD: [200, "AU CC CX HM KI NF NR TV"],
  AWG: [250, "AW"],
  AZN: [200, "AZ"],
  BAM: [200, "BA"],
  BBD: [250, "BB"],
  BDT: [15000, "BD"],
  BHD: [50, "BH"],
  BIF: [400000, "BI"],
  BMD: [120, "BM"],
  BND: [150, "BN"],
  BOB: [1500, "BO"],
  BSD: [120, "BS"],
  BTN: [12000, "BT"],
  BWP: [2000, "BW"],
  BYN: [400, "BY"],
  BZD: [250, "BZ"],
  CAD: [200, "CA"],
  CDF: [300000, "CD"],
  CHF: [100, "CH LI"],
  CLP: [120000, "CL"],
  CNY: [800, "CN"],
  COP: [400000, "CO"],
  CRC: [60000, "CR"],
  CUP: [3000, "CU"],
  CVE: [12000, "CV"],
  CZK: [3000, "CZ"],
  DJF: [20000, "DJ"],
  DKK: [800, "DK FO GL"],
  DOP: [8000, "DO"],
  DZD: [15000, "DZ"],
  EGP: [6000, "EG"],
  ERN: [2000, "ER"],
  ETB: [20000, "ET"],
  EUR: [120, "AD AT AX BE BG BL CY DE EE ES FI FR GF GP GR HR IE IT LT LU LV MC ME MF MQ MT NL PM PT RE SI SK SM TF VA XK YT"],
  FJD: [300, "FJ"],
  FKP: [100, "FK GS"],
  GBP: [100, "GB GG IM JE"],
  GEL: [300, "GE"],
  GHS: [1500, "GH"],
  GIP: [100, "GI"],
  GMD: [10000, "GM"],
  GNF: [1200000, "GN"],
  GTQ: [1000, "GT"],
  GYD: [25000, "GY"],
  HKD: [1000, "HK"],
  HNL: [3000, "HN"],
  HTG: [15000, "HT"],
  HUF: [40000, "HU"],
  IDR: [2500000, "ID"],
  ILS: [400, "IL PS"],
  INR: [12000, "IN"],
  IQD: [150000, "IQ"],
  IRR: [300000000, "IR"],
  ISK: [15000, "IS"],
  JMD: [20000, "JM"],
  JOD: [80, "JO"],
  JPY: [20000, "JP"],
  KES: [15000, "KE"],
  KGS: [10000, "KG"],
  KHR: [500000, "KH"],
  KMF: [60000, "KM"],
  KPW: [120000, "KP"],
  KRW: [150000, "KR"],
  KWD: [40, "KW"],
  KYD: [100, "KY"],
  KZT: [60000, "KZ"],
  LAK: [3000000, "LA"],
  LBP: [12000000, "LB"],
  LKR: [40000, "LK"],
  LRD: [25000, "LR"],
  LSL: [2000, "LS"],
  LYD: [800, "LY"],
  MAD: [1200, "EH MA"],
  MDL: [2000, "MD"],
  MGA: [600000, "MG"],
  MKD: [8000, "MK"],
  MMK: [500000, "MM"],
  MNT: [500000, "MN"],
  MOP: [1000, "MO"],
  MRU: [5000, "MR"],
  MUR: [6000, "MU"],
  MVR: [2000, "MV"],
  MWK: [200000, "MW"],
  MXN: [2500, "MX"],
  MYR: [500, "MY"],
  MZN: [8000, "MZ"],
  NAD: [2000, "NA"],
  NGN: [150000, "NG"],
  NIO: [5000, "NI"],
  NOK: [1200, "BV NO SJ"],
  NPR: [20000, "NP"],
  NZD: [250, "CK NU NZ PN TK"],
  OMR: [50, "OM"],
  PAB: [120, "PA"],
  PEN: [400, "PE"],
  PGK: [600, "PG"],
  PHP: [8000, "PH"],
  PKR: [30000, "PK"],
  PLN: [500, "PL"],
  PYG: [800000, "PY"],
  QAR: [500, "QA"],
  RON: [600, "RO"],
  RSD: [12000, "RS"],
  RUB: [10000, "RU"],
  RWF: [200000, "RW"],
  SAR: [500, "SA"],
  SBD: [1000, "SB"],
  SCR: [1500, "SC"],
  SDG: [600000, "SD"],
  SEK: [1200, "SE"],
  SGD: [150, "SG"],
  SHP: [100, "SH"],
  SLE: [3000, "SL"],
  SOS: [80000, "SO"],
  SRD: [5000, "SR"],
  SSP: [600000, "SS"],
  STN: [3000, "ST"],
  SYP: [15000, "SY"],
  SZL: [2000, "SZ"],
  THB: [4000, "TH"],
  TJS: [1200, "TJ"],
  TMT: [400, "TM"],
  TND: [400, "TN"],
  TOP: [300, "TO"],
  TRY: [6000, "TR"],
  TTD: [800, "TT"],
  TWD: [4000, "TW"],
  TZS: [300000, "TZ"],
  UAH: [6000, "UA"],
  UGX: [500000, "UG"],
  UYU: [5000, "UY"],
  UZS: [1500000, "UZ"],
  VES: [120000, "VE"],
  VND: [3000000, "VN"],
  VUV: [15000, "VU"],
  WST: [300, "WS"],
  XAF: [80000, "CF CG CM GA GQ TD"],
  XCD: [300, "AG AI DM GD KN LC MS VC"],
  XCG: [200, "AN CW SX"],
  XOF: [80000, "BF BJ CI GW ML NE SN TG"],
  XPF: [15000, "NC PF WF"],
  YER: [30000, "YE"],
  ZAR: [2000, "ZA"],
  ZMW: [2000, "ZM"],
  ZWG: [3000, "ZW"],
};

const BY_REGION = new Map(Object.entries(TABLE)
  .flatMap(([currency, [, regions]]) => regions.split(" ").map((r) => [r, currency] as const)));

/** Código ISO 4217 da moeda do país ("GB" → "GBP"). */
export function localCurrency(region: string | null | undefined): string {
  return BY_REGION.get((region ?? "").toUpperCase()) ?? "USD";
}

/** Valor sugerido por venda na moeda (ponto de partida, editável). */
export function defaultTicket(currency: string): number {
  return (TABLE[currency] ?? TABLE.USD)[0];
}

/** Limites do valor editável, proporcionais à moeda (BRL: 50 a 100.000). */
export function ticketLimits(currency: string): { min: number; max: number } {
  const base = defaultTicket(currency);
  const nice = (n: number) => Math.max(1, Math.round(n));
  return { min: nice(base / 14), max: nice(base * 143) };
}

export function formatLocal(amount: number, currency: string, lang: Lang): string {
  return new Intl.NumberFormat(dateTag(lang), { style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(amount);
}

/** Só o símbolo ("£", "R$", "MX$"), para o campo de edição. */
export function currencySymbol(currency: string, lang: Lang): string {
  return new Intl.NumberFormat(dateTag(lang), { style: "currency", currency }).formatToParts(0)
    .find((p) => p.type === "currency")?.value ?? currency;
}
