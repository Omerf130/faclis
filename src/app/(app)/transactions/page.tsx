import { listTransactionsForMonth } from "@/app/actions/transactions";
import { TransactionsView } from "@/components/transactions/TransactionsView";
import { requireCurrentUser } from "@/lib/auth/current-user";
import { getServerReportingMonthKey } from "@/lib/dates/server-reporting-month";
import {
  formatReportingMonthLabel,
  parseReportingMonthKey,
} from "@/lib/dates/reporting-month";
import { processDueRecurringSafely } from "@/lib/finance/recurring-service";

export default async function TransactionsPage() {
  const user = await requireCurrentUser();
  const monthKey = await getServerReportingMonthKey();
  await processDueRecurringSafely(user.householdId);
  const rows = await listTransactionsForMonth(monthKey);
  const parsed = parseReportingMonthKey(monthKey);
  const monthLabel = parsed ? formatReportingMonthLabel(parsed) : monthKey;

  return (
    <TransactionsView
      monthKey={monthKey}
      monthLabel={monthLabel}
      initialRows={rows}
    />
  );
}