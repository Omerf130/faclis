import { getServerReportingMonthKey } from "@/lib/dates/server-reporting-month";
import { buildLiveDashboardSnapshot } from "@/lib/finance/live-dashboard";
import { DashboardView } from "@/components/dashboard/DashboardView";
import { requireCurrentUser } from "@/lib/auth/current-user";
import { greetingFirstName } from "@/lib/user/profile";
import { israelCalendarDateISO, weekSundayContaining } from "@/lib/dates/israel-week";
import {
  buildWeeklyBudgetSnapshot,
  getPreviousWeekPositiveNotification,
} from "@/lib/finance/weekly-budget-service";
import {
  buildMonthlyBudgetSnapshot,
  getPreviousMonthBudgetSummary,
} from "@/lib/finance/monthly-budget-service";
import {
  listUpcomingRecurring,
  processDueRecurringSafely,
} from "@/lib/finance/recurring-service";

export default async function OverviewPage() {
  const user = await requireCurrentUser();
  const monthKey = await getServerReportingMonthKey();
  const todayISO = israelCalendarDateISO();
  const currentWeek = weekSundayContaining(todayISO);
  await processDueRecurringSafely(user.householdId);
  const [
    snapshot,
    weeklySnapshot,
    monthlySnapshot,
    previousWeekNotification,
    previousMonthSummary,
    upcomingRecurring,
  ] = await Promise.all([
    buildLiveDashboardSnapshot(user.householdId, monthKey),
    buildWeeklyBudgetSnapshot(user.householdId, currentWeek, todayISO),
    buildMonthlyBudgetSnapshot(user.householdId, monthKey),
    getPreviousWeekPositiveNotification(user.householdId, todayISO),
    getPreviousMonthBudgetSummary(user.householdId, todayISO),
    listUpcomingRecurring(user.householdId, todayISO),
  ]);
  return (
    <DashboardView
      snapshot={snapshot}
      greetingName={greetingFirstName(user)}
      weeklySnapshot={weeklySnapshot}
      monthlySnapshot={monthlySnapshot}
      previousWeekNotification={previousWeekNotification}
      previousMonthSummary={previousMonthSummary}
      upcomingRecurring={upcomingRecurring}
      todayISO={todayISO}
    />
  );
}