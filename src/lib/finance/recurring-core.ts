import { addDaysISO, israelWeekday } from "@/lib/dates/israel-week";
import { isValidEffectiveDateISO } from "@/lib/dates/effective-date";

export type RecurringFrequency = "weekly" | "monthly" | "bimonthly" | "yearly";
export type RecurringRegistrationMode = "automatic" | "manual";
export type RecurringStatus = "active" | "paused" | "cancelled";
export type RecurringOccurrenceStatus = "pending" | "registered" | "skipped";

export const RECURRING_FREQUENCIES: RecurringFrequency[] = [
  "weekly",
  "monthly",
  "bimonthly",
  "yearly",
];

export const RECURRING_FREQUENCY_LABELS: Record<RecurringFrequency, string> = {
  weekly: "שבועי",
  monthly: "חודשי",
  bimonthly: "כל חודשיים",
  yearly: "שנתי",
};

export const WEEKDAY_LABELS_HE = [
  "ראשון",
  "שני",
  "שלישי",
  "רביעי",
  "חמישי",
  "שישי",
  "שבת",
];

export type RecurrenceRule = {
  frequency: RecurringFrequency;
  startDateISO: string;
  /** 0 = Sunday … 6 = Saturday (weekly only). */
  weekday?: number | null;
  /** 1–31 (monthly, bimonthly, yearly). Clamped to the month's last day. */
  dayOfMonth?: number | null;
};

const MONTH_PERIOD: Record<Exclude<RecurringFrequency, "weekly">, number> = {
  monthly: 1,
  bimonthly: 2,
  yearly: 12,
};

/** Upper bound for any single expansion, as a guard against runaway loops. */
const MAX_EXPANSION = 1000;

function monthIndexOf(iso: string): number {
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7));
  return y * 12 + (m - 1);
}

export function daysInMonth(year: number, month1: number): number {
  return new Date(Date.UTC(year, month1, 0)).getUTCDate();
}

function dateForMonthIndex(index: number, day: number): string {
  const year = Math.floor(index / 12);
  const month1 = (index % 12) + 1;
  const d = Math.min(day, daysInMonth(year, month1));
  return `${year}-${String(month1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function validateRecurrenceRule(
  rule: RecurrenceRule,
): { ok: true } | { ok: false; errorHe: string } {
  if (!RECURRING_FREQUENCIES.includes(rule.frequency)) {
    return { ok: false, errorHe: "תדירות לא תקינה" };
  }
  if (!isValidEffectiveDateISO(rule.startDateISO)) {
    return { ok: false, errorHe: "תאריך התחלה לא תקין" };
  }
  if (rule.frequency === "weekly") {
    const w = rule.weekday;
    if (typeof w !== "number" || !Number.isInteger(w) || w < 0 || w > 6) {
      return { ok: false, errorHe: "יש לבחור יום בשבוע" };
    }
    return { ok: true };
  }
  const d = rule.dayOfMonth;
  if (typeof d !== "number" || !Number.isInteger(d) || d < 1 || d > 31) {
    return { ok: false, errorHe: "יש לבחור יום בחודש (1–31)" };
  }
  return { ok: true };
}

/** First scheduled date on or after `fromISO` (never before the start date). */
export function firstOccurrenceOnOrAfter(
  rule: RecurrenceRule,
  fromISO: string,
): string {
  const from = fromISO > rule.startDateISO ? fromISO : rule.startDateISO;

  if (rule.frequency === "weekly") {
    const weekday = rule.weekday ?? 0;
    const diff = (weekday - israelWeekday(from) + 7) % 7;
    return addDaysISO(from, diff);
  }

  const period = MONTH_PERIOD[rule.frequency];
  const day = rule.dayOfMonth ?? Number(rule.startDateISO.slice(8, 10));
  const anchor = monthIndexOf(rule.startDateISO);
  let k = Math.max(monthIndexOf(from), anchor);
  const offset = (k - anchor) % period;
  if (offset !== 0) k += period - offset;
  const candidate = dateForMonthIndex(k, day);
  return candidate >= from ? candidate : dateForMonthIndex(k + period, day);
}

export function nextOccurrenceAfter(rule: RecurrenceRule, dateISO: string): string {
  return firstOccurrenceOnOrAfter(rule, addDaysISO(dateISO, 1));
}

/** All scheduled dates within [fromISO, toISO] inclusive. */
export function occurrencesBetween(
  rule: RecurrenceRule,
  fromISO: string,
  toISO: string,
): string[] {
  const out: string[] = [];
  let d = firstOccurrenceOnOrAfter(rule, fromISO);
  while (d <= toISO && out.length < MAX_EXPANSION) {
    out.push(d);
    d = nextOccurrenceAfter(rule, d);
  }
  return out;
}

const HE_MONTHS = [
  "בינואר",
  "בפברואר",
  "במרץ",
  "באפריל",
  "במאי",
  "ביוני",
  "ביולי",
  "באוגוסט",
  "בספטמבר",
  "באוקטובר",
  "בנובמבר",
  "בדצמבר",
];

export function describeScheduleHe(rule: RecurrenceRule): string {
  if (rule.frequency === "weekly") {
    return `כל שבוע ביום ${WEEKDAY_LABELS_HE[rule.weekday ?? 0]}`;
  }
  const day = rule.dayOfMonth ?? Number(rule.startDateISO.slice(8, 10));
  const startMonth = Number(rule.startDateISO.slice(5, 7)) - 1;
  if (rule.frequency === "monthly") return `כל חודש ב-${day} לחודש`;
  if (rule.frequency === "bimonthly") {
    return `כל חודשיים ב-${day} לחודש (החל ${HE_MONTHS[startMonth]})`;
  }
  return `כל שנה ב-${day} ${HE_MONTHS[startMonth]}`;
}

export function formatScheduledDateHe(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("he-IL", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d, 12)));
}