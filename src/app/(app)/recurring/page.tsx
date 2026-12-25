import { requireCurrentUser } from "@/lib/auth/current-user";
import { getServerReportingMonthKey } from "@/lib/dates/server-reporting-month";
import { israelCalendarDateISO } from "@/lib/dates/israel-week";
import {
  buildRecurringSnapshot,
  processDueRecurringSafely,
} from "@/lib/finance/recurring-service";
import { RecurringView } from "@/components/recurring/RecurringView";

export default async function RecurringPage() {
  const user = await requireCurrentUser();
  const monthKey = await getServerReportingMonthKey();
  const todayISO = israelCalendarDateISO();
  await processDueRecurringSafely(user.householdId);
  const snapshot = await buildRecurringSnapshot(user.householdId, monthKey, todayISO);
  return <RecurringView snapshot={snapshot} />;
}