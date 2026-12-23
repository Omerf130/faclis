import {
  ISRAEL_TIME_ZONE,
  parseReportingMonthKey,
} from "@/lib/dates/reporting-month";

/** Reporting month key YYYY-MM from an effective date string. */
export function effectiveDateToMonthKey(effectiveDateISO: string): string {
  const [y, m] = effectiveDateISO.split("-");
  return `${y}-${m}`;
}

export function monthKeyToLabelShort(monthKey: string): string {
  const parsed = parseReportingMonthKey(monthKey);
  if (!parsed) return monthKey;
  const date = new Date(Date.UTC(parsed.year, parsed.month - 1, 15, 12, 0, 0));
  return new Intl.DateTimeFormat("he-IL", {
    timeZone: ISRAEL_TIME_ZONE,
    month: "short",
  }).format(date);
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  const index = y * 12 + (m - 1) + delta;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function lastNMonthKeys(endingMonthKey: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) =>
    shiftMonthKey(endingMonthKey, i - (count - 1)),
  );
}