import { requireCurrentUser } from "@/lib/auth/current-user";
import {
  israelCalendarDateISO,
  isValidWeekSundayISO,
  listWeekSundayOptions,
  weekSundayContaining,
} from "@/lib/dates/israel-week";
import { buildWeeklyBudgetSnapshot } from "@/lib/finance/weekly-budget-service";
import {
  buildMonthlyBudgetSnapshot,
  isValidMonthKey,
} from "@/lib/finance/monthly-budget-service";
import { getServerReportingMonthKey } from "@/lib/dates/server-reporting-month";
import { processDueRecurringSafely } from "@/lib/finance/recurring-service";
import { WeeklyBudgetPageView } from "@/components/weekly-budget/WeeklyBudgetPageView";

type Props = {
  searchParams: Promise<{ week?: string; tab?: string; month?: string }>;
};

export default async function BudgetsPage({ searchParams }: Props) {
  const user = await requireCurrentUser();
  const params = await searchParams;
  const todayISO = israelCalendarDateISO();
  const currentWeek = weekSundayContaining(todayISO);
  const weekParam = params.week?.trim();
  const weekSundayISO =
    weekParam && isValidWeekSundayISO(weekParam)
      ? weekParam
      : currentWeek;

  const monthParam = params.month?.trim();
  const monthKey =
    monthParam && isValidMonthKey(monthParam)
      ? monthParam
      : await getServerReportingMonthKey();
  await processDueRecurringSafely(user.householdId);
  const [snapshot, monthlySnapshot] = await Promise.all([
    buildWeeklyBudgetSnapshot(user.householdId, weekSundayISO, todayISO),
    buildMonthlyBudgetSnapshot(user.householdId, monthKey),
  ]);
  const weekOptions = listWeekSundayOptions(currentWeek, 26);
  const initialTab = params.tab === "monthly" ? "monthly" : "weekly";

  return (
    <WeeklyBudgetPageView
      snapshot={snapshot}
      monthlySnapshot={monthlySnapshot}
      weekOptions={weekOptions}
      todayISO={todayISO}
      initialTab={initialTab}
    />
  );
}