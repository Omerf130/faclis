export const REPORTING_MONTH_PARAM = "month";
export const ISRAEL_TIME_ZONE = "Asia/Jerusalem";

export type ReportingMonth = {
  year: number;
  /** 1–12 */
  month: number;
};

const MONTH_KEY_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function getCurrentReportingMonth(now: Date): ReportingMonth {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: ISRAEL_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);

  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  return { year, month };
}

export function reportingMonthToKey({ year, month }: ReportingMonth): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function parseReportingMonthKey(
  key: string | null | undefined,
): ReportingMonth | null {
  if (!key) return null;
  const match = MONTH_KEY_RE.exec(key);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]) };
}

/** Stable key for prerender Suspense fallbacks only (not shown after request middleware). */
export const REPORTING_MONTH_PRERENDER_KEY = "2025-01";

/** Valid explicit month key, otherwise current month in Asia/Jerusalem when `now` is provided. */
export function resolveReportingMonthKey(
  param: string | null | undefined,
  now?: Date,
): string {
  const parsed = parseReportingMonthKey(param);
  if (parsed) return reportingMonthToKey(parsed);
  if (!now) return REPORTING_MONTH_PRERENDER_KEY;
  return reportingMonthToKey(getCurrentReportingMonth(now));
}

export function isValidReportingMonthKey(key: string | null | undefined): boolean {
  return parseReportingMonthKey(key) !== null;
}

export function reportingMonthLabelFromEffectiveDateISO(
  effectiveDateISO: string,
): string {
  const parsed = parseReportingMonthKey(effectiveDateISO.slice(0, 7));
  return parsed
    ? formatReportingMonthLabel(parsed)
    : effectiveDateISO.slice(0, 7);
}

export function formatReportingMonthLabel({ year, month }: ReportingMonth): string {
  const date = new Date(Date.UTC(year, month - 1, 15, 12, 0, 0));
  return new Intl.DateTimeFormat("he-IL", {
    timeZone: ISRAEL_TIME_ZONE,
    month: "long",
    year: "numeric",
  }).format(date);
}

export function shiftReportingMonth(
  current: ReportingMonth,
  delta: number,
): ReportingMonth {
  const index = current.year * 12 + (current.month - 1) + delta;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return { year, month };
}

export function appendReportingMonthToHref(
  href: string,
  monthKey: string,
): string {
  const hashIndex = href.indexOf("#");
  const hash = hashIndex >= 0 ? href.slice(hashIndex) : "";
  const pathAndQuery = hashIndex >= 0 ? href.slice(0, hashIndex) : href;
  const [pathname, query = ""] = pathAndQuery.split("?");
  const params = new URLSearchParams(query);
  params.set(REPORTING_MONTH_PARAM, monthKey);
  const queryString = params.toString();
  return `${pathname}?${queryString}${hash}`;
}