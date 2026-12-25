import { formatIlsFromAgorot, type Agorot } from "@/lib/domain/money";
import type { MetricComparison, MetricKey, ReportAverages } from "@/lib/reports/report-aggregation";

export type ComparisonTone = "positive" | "negative" | "neutral";

/** Higher income or balance is good, higher expenses bad; savings and investments are not judged. */
const HIGHER_IS: Record<MetricKey | "balance", ComparisonTone> = {
  income: "positive",
  balance: "positive",
  expense: "negative",
  savings: "neutral",
  investment: "neutral",
};

export function formatAgorot(agorot: number): string {
  return formatIlsFromAgorot(agorot as Agorot);
}

export function formatSignedDifference(agorot: number): string {
  if (agorot === 0) return formatAgorot(0);
  return `${agorot > 0 ? "+" : "−"}${formatAgorot(Math.abs(agorot))}`;
}

export function comparisonTone(metric: MetricKey | "balance", c: MetricComparison): ComparisonTone {
  if (c.difference === 0) return "neutral";
  const higher = HIGHER_IS[metric];
  if (higher === "neutral") return "neutral";
  const up = c.difference > 0;
  if (higher === "positive") return up ? "positive" : "negative";
  return up ? "negative" : "positive";
}

export function comparisonText(c: MetricComparison): string {
  switch (c.state) {
    case "no-change":
      return "ללא שינוי לעומת תקופת ההשוואה";
    case "new-activity":
      return `פעילות חדשה (${formatSignedDifference(c.difference)}) — לא היו סכומים בתקופת ההשוואה`;
    default: {
      const direction = c.difference > 0 ? "עלייה" : "ירידה";
      const pct = c.percent === null ? "" : ` של ${Math.abs(c.percent)}%`;
      return `${direction}${pct} (${formatSignedDifference(c.difference)}) לעומת תקופת ההשוואה`;
    }
  }
}

export function averageText(averages: ReportAverages, metric: MetricKey): string {
  if (!averages.values) return "אין חודשים שחלפו בטווח — אין ממוצע";
  const base = `ממוצע חודשי ${formatAgorot(averages.values[metric])}`;
  return averages.includesPartialMonth ? `${base} (כולל חודש חלקי)` : base;
}