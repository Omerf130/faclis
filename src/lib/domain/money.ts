/**
 * Money is stored in integer agorot (1 ILS = 100 agorot) to avoid float drift.
 * Formatting helpers only — persistence arrives in a later checkpoint.
 */
export type Agorot = number & { readonly __brand: unique symbol };

export function ilsToAgorot(ils: number): Agorot {
  return Math.round(ils * 100) as Agorot;
}

export function formatIlsFromAgorot(agorot: Agorot, locale = "he-IL"): string {
  const ils = agorot / 100;
  const formatted = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "ILS",
    currencyDisplay: "symbol",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(ils);
  return formatted.replace(/[\u00a0\u202f]/g, " ");
}