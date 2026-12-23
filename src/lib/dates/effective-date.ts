import {
  getCurrentReportingMonth,
  ISRAEL_TIME_ZONE,
  reportingMonthToKey,
} from "@/lib/dates/reporting-month";
import { effectiveDateToMonthKey } from "@/lib/finance/month-key";

const ISO_DATE_RE = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export function isValidEffectiveDateISO(iso: string): boolean {
  if (!ISO_DATE_RE.test(iso)) return false;
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function getIsraelTodayISO(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ISRAEL_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function assertEffectiveDateNotFuture(
  effectiveDateISO: string,
  now = new Date(),
): { ok: true } | { ok: false; errorHe: string } {
  const today = getIsraelTodayISO(now);
  if (effectiveDateISO > today) {
    return {
      ok: false,
      errorHe: "לא ניתן לרשום תנועה שהושלמה בתאריך עתידי",
    };
  }
  return { ok: true };
}

export function defaultEffectiveDateForMonth(
  monthKey: string,
  now = new Date(),
): string {
  const currentKey = reportingMonthToKey(getCurrentReportingMonth(now));
  if (monthKey === currentKey) return getIsraelTodayISO(now);

  const lastDay = lastDayOfMonthKey(monthKey);
  const today = getIsraelTodayISO(now);
  if (monthKey > effectiveDateToMonthKey(today)) {
    return `${monthKey}-01`;
  }
  return lastDay;
}

function lastDayOfMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0));
  const day = String(last.getUTCDate()).padStart(2, "0");
  const month = String(m).padStart(2, "0");
  return `${y}-${month}-${day}`;
}