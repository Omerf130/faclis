import { getServerReportingMonthKey } from "@/lib/dates/server-reporting-month";
import { buildLiveDashboardSnapshot } from "@/lib/finance/live-dashboard";
import { DashboardView } from "@/components/dashboard/DashboardView";
import { requireCurrentUser } from "@/lib/auth/current-user";
import { greetingFirstName } from "@/lib/user/profile";

export default async function OverviewPage() {
  const user = await requireCurrentUser();
  const monthKey = await getServerReportingMonthKey();
  const snapshot = await buildLiveDashboardSnapshot(
    user.householdId,
    monthKey,
  );
  return (
    <DashboardView
      snapshot={snapshot}
      greetingName={greetingFirstName(user)}
    />
  );
}