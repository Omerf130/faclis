import { isValidEffectiveDateISO } from "@/lib/dates/effective-date";
import { ISRAEL_TIME_ZONE, parseReportingMonthKey } from "@/lib/dates/reporting-month";
import { shiftMonthKey } from "@/lib/finance/month-key";

export const REPORT_PERIOD_PARAM = "period";
export const REPORT_FROM_PARAM = "from";
export const REPORT_TO_PARAM = "to";
export const REPORT_TABS = [
  { id: "overview", label: "סקירה כללית" },
  { id: "income", label: "הכנסות" },
  { id: "expenses", label: "הוצאות" },
  { id: "savings", label: "חיסכון והשקעות" },
  { id: "budgets", label: "תקציבים" },
] as const;
export type ReportTab = (typeof REPORT_TABS)[number]["id"];

export function parseReportTab(raw: unknown): ReportTab {
  return REPORT_TABS.find(({ id }) => id === raw)?.id ?? "overview";
}

export type ReportPreset = "month" | "quarter" | "half" | "year";
export type ReportPeriodKind = ReportPreset | "custom";

export const DEFAULT_REPORT_PERIOD: ReportPreset = "half";
export const MAX_CUSTOM_RANGE_YEARS = 5;

export const PRESET_MONTHS: Record<ReportPreset, number> = {
  month: 1,
  quarter: 3,
  half: 6,
  year: 12,
};

export const REPORT_PERIOD_LABELS: Record<ReportPeriodKind, string> = {
  month: "חודש",
  quarter: "רבעון",
  half: "חצי שנה",
  year: "שנה",
  custom: "טווח מותאם אישית",
};

export type DateRange = { startISO: string; endISO: string };

export type ResolvedReportPeriod = {
  kind: ReportPeriodKind;
  range: DateRange;
  /** Month keys (YYYY-MM) intersecting the range, oldest first. */
  monthKeys: string[];
};

export type ReportPeriodResolution =
  | { ok: true; period: ResolvedReportPeriod }
  | { ok: false; errorHe: string; kind: "custom"; fromISO: string; toISO: string };

export type ComparisonPlan = {
  /** Last day whose data is treated as history (≤ range end). */
  currentCutoffISO: string;
  /** Current range is still in progress (today falls before its end). */
  isIncomplete: boolean;
  /** Entire range starts after today. */
  isFutureOnly: boolean;
  /** Range actually compared for the current period (start … cutoff). */
  currentCompared: DateRange | null;
  previous: DateRange | null;
};

// --- Calendar helpers (UTC day arithmetic on YYYY-MM-DD strings) -----------

const DAY_MS = 86_400_000;

function isoToDayNumber(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
}

function dayNumberToISO(n: number): string {
  const dt = new Date(n * DAY_MS);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysISO(iso: string, days: number): string {
  return dayNumberToISO(isoToDayNumber(iso) + days);
}

export function daysInclusive(startISO: string, endISO: string): number {
  return isoToDayNumber(endISO) - isoToDayNumber(startISO) + 1;
}

export function monthStartISO(monthKey: string): string {
  return `${monthKey}-01`;
}

export function daysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function monthEndISO(monthKey: string): string {
  return `${monthKey}-${String(daysInMonth(monthKey)).padStart(2, "0")}`;
}

export function monthKeysBetween(startISO: string, endISO: string): string[] {
  const keys: string[] = [];
  let key = startISO.slice(0, 7);
  const last = endISO.slice(0, 7);
  while (key <= last) {
    keys.push(key);
    key = shiftMonthKey(key, 1);
  }
  return keys;
}

function monthIndex(monthKey: string): number {
  const [y, m] = monthKey.split("-").map(Number);
  return y * 12 + (m - 1);
}

/** Same day-of-month in another month, clamped to that month's length. */
function sameDayInMonth(monthKey: string, day: number): string {
  const d = Math.min(day, daysInMonth(monthKey));
  return `${monthKey}-${String(d).padStart(2, "0")}`;
}

function shiftYearsISO(iso: string, years: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const key = `${y + years}-${String(m).padStart(2, "0")}`;
  return sameDayInMonth(key, d);
}

// --- Period resolution -------------------------------------------------------

export function parseReportPeriodKind(raw: string | null | undefined): ReportPeriodKind {
  return raw === "month" ||
    raw === "quarter" ||
    raw === "half" ||
    raw === "year" ||
    raw === "custom"
    ? raw
    : DEFAULT_REPORT_PERIOD;
}

/** Rolling calendar-month range ending with the selected reporting month. */
export function presetRange(preset: ReportPreset, monthKey: string): DateRange {
  const startKey = shiftMonthKey(monthKey, -(PRESET_MONTHS[preset] - 1));
  return { startISO: monthStartISO(startKey), endISO: monthEndISO(monthKey) };
}

export function validateCustomRange(
  fromISO: string,
  toISO: string,
): { ok: true; range: DateRange } | { ok: false; errorHe: string } {
  if (!isValidEffectiveDateISO(fromISO) || !isValidEffectiveDateISO(toISO)) {
    return { ok: false, errorHe: "יש לבחור תאריך התחלה ותאריך סיום תקינים" };
  }
  if (fromISO > toISO) {
    return { ok: false, errorHe: "תאריך ההתחלה חייב להיות לפני תאריך הסיום או שווה לו" };
  }
  const maxEnd = addDaysISO(shiftYearsISO(fromISO, MAX_CUSTOM_RANGE_YEARS), -1);
  if (toISO > maxEnd) {
    return { ok: false, errorHe: `הטווח המרבי הוא ${MAX_CUSTOM_RANGE_YEARS} שנים` };
  }
  return { ok: true, range: { startISO: fromISO, endISO: toISO } };
}

export function resolveReportPeriod(input: {
  period: string | null | undefined;
  from: string | null | undefined;
  to: string | null | undefined;
  monthKey: string;
}): ReportPeriodResolution {
  const kind = parseReportPeriodKind(input.period);
  if (!parseReportingMonthKey(input.monthKey)) {
    throw new Error(`Invalid reporting month key: ${input.monthKey}`);
  }
  if (kind === "custom") {
    const fromISO = input.from?.trim() ?? "";
    const toISO = input.to?.trim() ?? "";
    const res = validateCustomRange(fromISO, toISO);
    if (!res.ok) return { ok: false, errorHe: res.errorHe, kind, fromISO, toISO };
    return {
      ok: true,
      period: {
        kind,
        range: res.range,
        monthKeys: monthKeysBetween(res.range.startISO, res.range.endISO),
      },
    };
  }
  const range = presetRange(kind, input.monthKey);
  return {
    ok: true,
    period: { kind, range, monthKeys: monthKeysBetween(range.startISO, range.endISO) },
  };
}

// --- Comparison --------------------------------------------------------------

/**
 * Presets compare with the preceding range of the same number of calendar
 * months; custom ranges with the preceding range of the same number of days.
 * When the current range is still running, the previous range is cut at the
 * equivalent elapsed point so both sides cover the same span.
 */
export function planComparison(period: ResolvedReportPeriod, todayISO: string): ComparisonPlan {
  const { startISO, endISO } = period.range;

  if (startISO > todayISO) {
    return {
      currentCutoffISO: endISO,
      isIncomplete: false,
      isFutureOnly: true,
      currentCompared: null,
      previous: null,
    };
  }

  const isIncomplete = todayISO < endISO;
  const cutoff = isIncomplete ? todayISO : endISO;

  if (period.kind === "custom") {
    const totalDays = daysInclusive(startISO, endISO);
    const prevStart = addDaysISO(startISO, -totalDays);
    const elapsed = daysInclusive(startISO, cutoff);
    return {
      currentCutoffISO: cutoff,
      isIncomplete,
      isFutureOnly: false,
      currentCompared: { startISO, endISO: cutoff },
      previous: { startISO: prevStart, endISO: addDaysISO(prevStart, elapsed - 1) },
    };
  }

  const months = period.monthKeys.length;
  const startKey = startISO.slice(0, 7);
  const prevStartKey = shiftMonthKey(startKey, -months);
  let prevEnd = monthEndISO(shiftMonthKey(startKey, -1));
  if (isIncomplete) {
    const offset = monthIndex(cutoff.slice(0, 7)) - monthIndex(startKey);
    const prevCutoffKey = shiftMonthKey(prevStartKey, offset);
    prevEnd = sameDayInMonth(prevCutoffKey, Number(cutoff.slice(8, 10)));
  }
  return {
    currentCutoffISO: cutoff,
    isIncomplete,
    isFutureOnly: false,
    currentCompared: { startISO, endISO: cutoff },
    previous: { startISO: monthStartISO(prevStartKey), endISO: prevEnd },
  };
}

// --- Labels ------------------------------------------------------------------

export function formatReportDateHe(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("he-IL", {
    timeZone: ISRAEL_TIME_ZONE,
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(y, m - 1, d, 12)));
}

export function formatReportRangeHe(range: DateRange): string {
  return `${formatReportDateHe(range.startISO)} – ${formatReportDateHe(range.endISO)}`;
}