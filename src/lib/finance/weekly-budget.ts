import type { Agorot } from "@/lib/domain/money";
import type { SampleTransaction } from "@/lib/fixtures/types";
export type WeeklyBudgetPeriod = {
  id: string;
  active: boolean;
  budgetAgorot: Agorot;
  startISO: string;
  endISO: string;
};

export type WeeklyBudgetVisualState =
  | "none"
  | "normal"
  | "warning"
  | "utilized"
  | "exceeded";

export type WeeklyBudgetMetrics = {
  period: WeeklyBudgetPeriod | null;
  consumedAgorot: Agorot;
  remainingAgorot: Agorot;
  utilizationPercent: number;
  visualState: WeeklyBudgetVisualState;
  remainingDays: number;
};

const OUTGOING_FOR_WEEKLY = new Set<string>([
  "expense",
  "savings",
  "investment",
]);

function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
}

function daysInclusiveBetween(startISO: string, endISO: string): number {
  const start = parseISODate(startISO).getTime();
  const end = parseISODate(endISO).getTime();
  const dayMs = 24 * 60 * 60 * 1000;
  return Math.max(0, Math.round((end - start) / dayMs) + 1);
}

function remainingDaysInclusive(todayISO: string, endISO: string): number {
  const today = parseISODate(todayISO).getTime();
  const end = parseISODate(endISO).getTime();
  const dayMs = 24 * 60 * 60 * 1000;
  if (today > end) return 0;
  return Math.round((end - today) / dayMs) + 1;
}

function isDateInRange(iso: string, startISO: string, endISO: string): boolean {
  const t = parseISODate(iso).getTime();
  return (
    t >= parseISODate(startISO).getTime() &&
    t <= parseISODate(endISO).getTime()
  );
}

export function deriveWeeklyVisualState(
  utilizationPercent: number,
  active: boolean,
): WeeklyBudgetVisualState {
  if (!active) return "none";
  if (utilizationPercent > 100) return "exceeded";
  if (utilizationPercent === 100) return "utilized";
  if (utilizationPercent >= 80) return "warning";
  return "normal";
}

export function computeWeeklyBudgetMetrics(
  transactions: SampleTransaction[],
  period: WeeklyBudgetPeriod | null,
  /** Demo “today” for remaining days (Asia/Jerusalem calendar date). */
  todayISO: string,
): WeeklyBudgetMetrics {
  if (!period?.active) {
    return {
      period: null,
      consumedAgorot: 0 as Agorot,
      remainingAgorot: 0 as Agorot,
      utilizationPercent: 0,
      visualState: "none",
      remainingDays: 0,
    };
  }

  const assigned = transactions.filter(
    (t) =>
      t.status === "completed" &&
      t.weeklyBudgetId === period.id &&
      OUTGOING_FOR_WEEKLY.has(t.kind) &&
      isDateInRange(t.effectiveDateISO, period.startISO, period.endISO),
  );

  const consumed = assigned.reduce((sum, t) => sum + t.amountAgorot, 0) as Agorot;
  const remaining = (period.budgetAgorot - consumed) as Agorot;
  const utilizationPercent =
    period.budgetAgorot === 0
      ? 0
      : Math.round((consumed / period.budgetAgorot) * 100);

  return {
    period,
    consumedAgorot: consumed,
    remainingAgorot: remaining,
    utilizationPercent,
    visualState: deriveWeeklyVisualState(
      utilizationPercent,
      period.active,
    ),
    remainingDays: remainingDaysInclusive(todayISO, period.endISO),
  };
}

export function formatIsraelDateRangeHe(
  startISO: string,
  endISO: string,
): string {
  const fmt = new Intl.DateTimeFormat("he-IL", {
    day: "numeric",
    month: "short",
  });
  return `${fmt.format(parseISODate(startISO))} – ${fmt.format(parseISODate(endISO))}`;
}

export { daysInclusiveBetween };