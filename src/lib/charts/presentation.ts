import type { Agorot } from "@/lib/domain/money";
import { formatIlsFromAgorot } from "@/lib/domain/money";

/** Convert internal agorot to ILS for Recharts scales (single presentation boundary). */
export function agorotToChartIls(agorot: Agorot | number): number {
  return (agorot as number) / 100;
}

export function formatChartYAxisIls(ils: number): string {
  const abs = Math.abs(ils);
  if (abs >= 10_000) {
    return new Intl.NumberFormat("he-IL", {
      notation: "compact",
      maximumFractionDigits: 0,
    }).format(ils);
  }
  if (abs >= 1_000) {
    const k = ils / 1000;
    return Number.isInteger(k) ? `${k}k` : `${k.toFixed(1)}k`;
  }
  return String(Math.round(ils));
}

export function formatChartTooltipFromAgorot(agorot: number): string {
  return formatIlsFromAgorot(agorot as Agorot);
}