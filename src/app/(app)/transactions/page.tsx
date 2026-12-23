import { listTransactionsForMonth } from "@/app/actions/transactions";
import { TransactionsView } from "@/components/transactions/TransactionsView";
import { getServerReportingMonthKey } from "@/lib/dates/server-reporting-month";
import {
  formatReportingMonthLabel,
  parseReportingMonthKey,
} from "@/lib/dates/reporting-month";

export default async function TransactionsPage() {
  const monthKey = await getServerReportingMonthKey();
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