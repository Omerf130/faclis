const ISRAEL_TZ = "Asia/Jerusalem";

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function israelCalendarDateISO(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ISRAEL_TZ }).format(now);
}

function parseISOToUtcMidday(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
}

export function addDaysISO(iso: string, days: number): string {
  const t = parseISOToUtcMidday(iso).getTime() + days * 86_400_000;
  const dt = new Date(t);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

export function israelWeekday(iso: string): number {
  const short = new Intl.DateTimeFormat("en-US", {
    timeZone: ISRAEL_TZ,
    weekday: "short",
  }).format(parseISOToUtcMidday(iso));
  return WEEKDAY_MAP[short] ?? 0;
}

/** Sunday (YYYY-MM-DD) of the Israel-local week containing `iso`. */
export function weekSundayContaining(iso: string): string {
  const dow = israelWeekday(iso);
  return addDaysISO(iso, -dow);
}

export function isValidWeekSundayISO(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  return weekSundayContaining(iso) === iso;
}

export function weekRangeFromSunday(weekSundayISO: string): {
  startISO: string;
  endISO: string;
} {
  return { startISO: weekSundayISO, endISO: addDaysISO(weekSundayISO, 6) };
}

export function shiftWeekSunday(weekSundayISO: string, weeks: number): string {
  return addDaysISO(weekSundayISO, weeks * 7);
}

export type WeekTemporalState = "current" | "past" | "future";

export function weekTemporalState(
  weekSundayISO: string,
  todayISO = israelCalendarDateISO(),
): WeekTemporalState {
  const currentSunday = weekSundayContaining(todayISO);
  if (weekSundayISO === currentSunday) return "current";
  return weekSundayISO < currentSunday ? "past" : "future";
}

export function previousWeekSunday(weekSundayISO: string): string {
  return shiftWeekSunday(weekSundayISO, -1);
}

export function listWeekSundayOptions(
  centerSundayISO: string,
  radiusWeeks = 26,
): { value: string; label: string }[] {
  const out: { value: string; label: string }[] = [];
  for (let i = -radiusWeeks; i <= radiusWeeks; i++) {
    const value = shiftWeekSunday(centerSundayISO, i);
    out.push({ value, label: formatIsraelWeekRangeHe(value) });
  }
  return out;
}

export function formatIsraelWeekRangeHe(weekSundayISO: string): string {
  return formatIsraelWeekRangeNavHe(weekSundayISO);
}

/** Week range for navigation — includes years when the week spans months/years. */
export function formatIsraelWeekRangeNavHe(weekSundayISO: string): string {
  const { startISO, endISO } = weekRangeFromSunday(weekSundayISO);
  const startYear = startISO.slice(0, 4);
  const endYear = endISO.slice(0, 4);
  const startMonth = startISO.slice(5, 7);
  const endMonth = endISO.slice(5, 7);

  const fmtDayMonth = new Intl.DateTimeFormat("he-IL", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const fmtDayMonthYear = new Intl.DateTimeFormat("he-IL", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

  const startDate = parseISOToUtcMidday(startISO);
  const endDate = parseISOToUtcMidday(endISO);

  if (startYear !== endYear) {
    return `${fmtDayMonthYear.format(startDate)} – ${fmtDayMonthYear.format(endDate)}`;
  }
  if (startMonth !== endMonth) {
    return `${fmtDayMonthYear.format(startDate)} – ${fmtDayMonthYear.format(endDate)}`;
  }
  return `${fmtDayMonth.format(startDate)} – ${fmtDayMonth.format(endDate)}`;
}