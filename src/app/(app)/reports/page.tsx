import { requireCurrentUser } from "@/lib/auth/current-user";
import { getServerReportingMonthKey } from "@/lib/dates/server-reporting-month";
import { israelCalendarDateISO } from "@/lib/dates/israel-week";
import { isValidReportingMonthKey } from "@/lib/dates/reporting-month";
import { parseReportTab, resolveReportPeriod } from "@/lib/reports/report-period";
import {
  buildReportData,
  type ReportDetails,
  syncRecurringForReport,
  type RecurringSyncStatus,
  type ReportOverview,
} from "@/lib/reports/report-service";
import { ReportsView } from "@/components/reports/ReportsView";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function single(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export default async function ReportsPage({ searchParams }: Props) {
  const user = await requireCurrentUser();
  const params = await searchParams;
  const tab = parseReportTab(params.tab);
  const monthParam = single(params.month)?.trim();
  const monthKey =
    monthParam && isValidReportingMonthKey(monthParam)
      ? monthParam
      : await getServerReportingMonthKey();
  const todayISO = israelCalendarDateISO();

  const resolution = resolveReportPeriod({
    period: single(params.period),
    from: single(params.from),
    to: single(params.to),
    monthKey,
  });

  let overview: ReportOverview | null = null;
  let details: ReportDetails | null = null;
  let recurringStatus: RecurringSyncStatus | null = null;
  let loadFailed = false;

  if (resolution.ok) {
    recurringStatus = await syncRecurringForReport(user.householdId, todayISO);
    try {
      ({ overview, details } = await buildReportData(user.householdId, resolution.period, todayISO, tab));
    } catch (error) {
      console.error("[reports] report query failed", error);
      loadFailed = true;
    }
  }

  const kind = resolution.ok ? resolution.period.kind : resolution.kind;
  const customFrom = resolution.ok ? resolution.period.range.startISO : resolution.fromISO;
  const customTo = resolution.ok ? resolution.period.range.endISO : resolution.toISO;

  return (
    <ReportsView
      tab={tab}
      details={details}
      kind={kind}
      customFrom={customFrom}
      customTo={customTo}
      periodError={resolution.ok ? null : resolution.errorHe}
      overview={overview}
      recurringStatus={recurringStatus}
      loadFailed={loadFailed}
    />
  );
}