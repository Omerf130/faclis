import {
  AlertTriangle,
  CalendarClock,
  Info,
  Lightbulb,
  PiggyBank,
  Scale,
  ShoppingCart,
  TrendingUp,
  Wallet,
} from "lucide-react";
import type { ReactNode } from "react";
import { PageHeading } from "@/components/ui/PageHeading/PageHeading";
import { Card } from "@/components/ui/Card/Card";
import { EmptyState } from "@/components/ui/EmptyState/EmptyState";
import { IncomeVsExpensesChart } from "@/components/charts/IncomeVsExpensesChart";
import { ReportBalanceChart } from "@/components/reports/charts/ReportBalanceChart";
import { ReportAllocationChart } from "@/components/reports/charts/ReportAllocationChart";
import { ReportPeriodSelector } from "@/components/reports/ReportPeriodSelector";
import { ReportsTabs } from "@/components/reports/ReportsTabs";
import { ReportMonthlySummary } from "@/components/reports/ReportMonthlySummary";
import type { MetricKey } from "@/lib/reports/report-aggregation";
import type { RecurringSyncStatus, ReportDetails, ReportOverview } from "@/lib/reports/report-service";
import type { Insight } from "@/lib/reports/report-insights";
import { BudgetReportView } from "./BudgetReportView";
import { AnalyticsView } from "./AnalyticsView";
import { ChartCard, MetricCard } from "./ReportCards";
import {
  comparisonText,
  comparisonTone,
  formatAgorot,
} from "@/lib/reports/report-format";
import {
  formatReportDateHe,
  formatReportRangeHe,
  type ReportPeriodKind,
  type ReportTab,
} from "@/lib/reports/report-period";
import styles from "./ReportsView.module.scss";

export type ReportsViewProps = {
  tab: ReportTab;
  details: ReportDetails | null;
  kind: ReportPeriodKind;
  customFrom: string;
  customTo: string;
  periodError: string | null;
  overview: ReportOverview | null;
  recurringStatus: RecurringSyncStatus | null;
  loadFailed: boolean;
};

const METRICS: { key: MetricKey; label: string; icon: ReactNode }[] = [
  { key: "income", label: "סך הכנסות", icon: <Wallet size={18} /> },
  { key: "expense", label: "סך הוצאות", icon: <ShoppingCart size={18} /> },
  { key: "savings", label: "סך חסכונות", icon: <PiggyBank size={18} /> },
  { key: "investment", label: "סך השקעות", icon: <TrendingUp size={18} /> },
];

export function ReportsView(props: ReportsViewProps) {
  const { overview } = props;
  const rangeLabel = overview ? formatReportRangeHe(overview.period.range) : null;
  const comparisonLabel = overview?.comparison
    ? formatReportRangeHe(overview.comparison.range)
    : null;

  return (
    <div className={styles.page}>
      <div className={styles.headingWrap}>
        <PageHeading title="דוחות וניתוחים" description="תמונה רחבה של ההתנהלות הכלכלית שלך" />
      </div>

      <ReportsTabs active={props.tab} />

      <div id="report-panel" role="tabpanel" aria-labelledby={`report-tab-${props.tab}`} className={styles.panel}>
        <ReportPeriodSelector
          key={`${props.kind}|${props.customFrom}|${props.customTo}`}
          kind={props.kind}
          customFrom={props.customFrom}
          customTo={props.customTo}
          rangeLabel={rangeLabel}
          comparisonLabel={comparisonLabel}
          errorHe={props.periodError}
        />

        <ReportBody {...props} />
      </div>
    </div>
  );
}

function ReportBody({ overview, details, periodError, recurringStatus, loadFailed }: ReportsViewProps) {
  if (periodError) {
    return (
      <EmptyState
        icon={<CalendarClock size={24} />}
        title="טווח התאריכים אינו תקין"
        description="תקנו את תאריכי ההתחלה והסיום כדי להציג את הדוח."
      />
    );
  }
  if (loadFailed || !overview) {
    return (
      <EmptyState
        icon={<AlertTriangle size={24} />}
        title="לא ניתן לטעון את הדוח"
        description="אירעה שגיאה בשליפת הנתונים. לא מוצגים נתונים חלקיים — נסו לרענן את הדף."
      />
    );
  }

  const { plan, totals, comparison } = overview;

  return (
    <>
      <Notices overview={overview} recurringStatus={recurringStatus} />

      {plan.isFutureOnly ? (
        <EmptyState
          icon={<CalendarClock size={24} />}
          title="הטווח שנבחר עדיין לא התחיל"
          description="אין עדיין היסטוריה פיננסית לתקופה עתידית. בחרו חודש או טווח שכבר התחילו."
        />
      ) : details?.tab === "budgets" ? (
        <BudgetReportView report={details.report} />
      ) : details && details.tab !== "overview" ? (
        <AnalyticsView key={`${details.tab}:${overview.period.range.startISO}:${overview.period.range.endISO}`} overview={overview} details={details} />
      ) : totals.transactionCount === 0 ? (
        <EmptyState
          title="אין תנועות בתקופה שנבחרה"
          description={
            comparison?.hasData
              ? `בתקופת ההשוואה נרשמו תנועות, אך בטווח הנוכחי לא נרשמה אף תנועה.`
              : "לא נרשמו תנועות בטווח הזה. הוסיפו תנועות או בחרו תקופה אחרת."
          }
        />
      ) : (
        <>
          <section className={styles.summaryGrid} aria-label="סיכום התקופה">
            <BalanceCard overview={overview} />
            <div className={styles.metricGrid}>
              {METRICS.map((m) => (
                <MetricCard key={m.key} overview={overview} metric={m.key} label={m.label} icon={m.icon} />
              ))}
            </div>
          </section>

          <Insights items={recurringStatus === "ok" ? details?.insights ?? [] : []} />

          <div className={styles.chartGrid}>
            <ChartCard title="הכנסות מול הוצאות" note="הוצאות צרכניות בלבד, ללא חסכונות והשקעות">
              <IncomeVsExpensesChart
                data={overview.buckets
                  .filter((b) => b.status !== "future")
                  .map((b) => ({
                    monthKey: b.monthKey,
                    labelShort: b.labelShort,
                    income: b.income,
                    expense: b.expense,
                    available: b.balance,
                  }))}
              />
            </ChartCard>
            <ChartCard
              title="מגמת יתרה חודשית"
              note="יתרת כל חודש בנפרד — אינה יתרה מצטברת ואינה יתרת חשבון בנק"
            >
              <BalanceTrend overview={overview} />
            </ChartCard>
          </div>

          <ChartCard
            title="חלוקת ההכנסה החודשית"
            note="אחוז מההכנסה של כל חודש. חריגה מעל 100% מציינת גירעון."
          >
            <ReportAllocationChart data={overview.allocation} />
            <AllocationExceptions overview={overview} />
          </ChartCard>

          <ReportMonthlySummary buckets={overview.buckets} totals={totals} />
        </>
      )}
    </>
  );
}

function Insights({ items }: { items: Insight[] }) {
  return (
    <Card padding="sm" className={styles.insights}>
      <h2 className={styles.chartTitle}><Lightbulb size={17} aria-hidden />תובנות מהתקופה</h2>
      {items.length ? (
        <ul>
          {items.map(({ id, text, tone }) => (
            <li key={id} data-tone={tone}>
              {tone === "negative" ? <AlertTriangle size={15} aria-hidden /> :
                tone === "savings" ? <PiggyBank size={15} aria-hidden /> : <Info size={15} aria-hidden />}
              {text}
            </li>
          ))}
        </ul>
      ) : <p className={styles.chartNote}>אין מספיק נתונים לתובנות משמעותיות בתקופה זו.</p>}
    </Card>
  );
}

function Notices({
  overview,
  recurringStatus,
}: {
  overview: ReportOverview;
  recurringStatus: RecurringSyncStatus | null;
}) {
  const items: { tone: "warning" | "info"; text: string }[] = [];
  if (recurringStatus === "failed") {
    items.push({
      tone: "warning",
      text: "עיבוד התנועות הקבועות נכשל. ייתכן שתנועות קבועות שהגיע מועדן עדיין לא נכללות בסכומים.",
    });
  } else if (recurringStatus === "backlog") {
    items.push({
      tone: "warning",
      text: "חלק מהתנועות הקבועות שהגיע מועדן עדיין ממתינות לעיבוד, ולכן הסכומים עשויים להיות חלקיים. רעננו את הדף כדי להשלים.",
    });
  }
  if (overview.plan.isIncomplete && !overview.plan.isFutureOnly) {
    items.push({
      tone: "info",
      text: `התקופה עדיין לא הסתיימה — הנתונים מעודכנים עד ${formatReportDateHe(overview.plan.currentCutoffISO)}, וההשוואה נחתכת בנקודה המקבילה.`,
    });
  }
  if (overview.comparison && !overview.comparison.hasData && overview.totals.transactionCount > 0) {
    items.push({ tone: "info", text: "אין תנועות בתקופת ההשוואה, ולכן לא מוצג שינוי באחוזים." });
  }
  if (items.length === 0) return null;
  const hasWarning = items.some((n) => n.tone === "warning");
  return (
    <div
      className={styles.noticePanel}
      data-tone={hasWarning ? "warning" : "info"}
      role={hasWarning ? "alert" : "note"}
      aria-label="הערות לדוח"
    >
      <ul className={styles.notices}>
        {items.map((n) => (
          <li key={n.text} className={styles.notice} data-tone={n.tone}>
            {n.tone === "warning" ? <AlertTriangle size={15} aria-hidden /> : <Info size={15} aria-hidden />}
            <span>{n.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function BalanceTrend({ overview }: { overview: ReportOverview }) {
  const elapsed = overview.buckets.filter((b) => b.status !== "future");
  if (elapsed.length === 1) {
    const b = elapsed[0];
    const partial = b.status === "current" || b.status === "partial";
    return (
      <div className={styles.singleMonth} data-tone={signTone(b.balance)}>
        <span className={styles.singleMonthLabel}>
          {b.label}
          {partial ? <span className={styles.statusChip}>חודש חלקי</span> : null}
        </span>
        <p className={styles.singleMonthAmount}>{formatAgorot(b.balance)}</p>
        <p className={styles.singleMonthNote}>
          יתרה חודשית לחודש זה. מגמה מוצגת כאשר התקופה כוללת לפחות שני חודשים.
        </p>
      </div>
    );
  }
  return (
    <ReportBalanceChart
      data={elapsed.map((b) => ({
        monthKey: b.monthKey,
        labelShort: b.labelShort,
        balance: b.balance,
        partial: b.status === "current" || b.status === "partial",
      }))}
    />
  );
}

function signTone(v: number): "positive" | "negative" | "neutral" {
  return v > 0 ? "positive" : v < 0 ? "negative" : "neutral";
}

function BalanceCard({ overview }: { overview: ReportOverview }) {
  const { totals, comparison } = overview;
  const c = comparison?.hasData ? comparison.metrics.balance : null;
  return (
    <Card className={styles.balanceCard} data-tone={signTone(totals.balance)}>
      <div className={styles.balanceHead}>
        <span className={styles.balanceIcon} aria-hidden>
          <Scale size={20} />
        </span>
        <h2 className={styles.balanceTitle}>יתרה מצטברת בתקופה</h2>
      </div>
      <p className={styles.balanceAmount}>{formatAgorot(totals.balance)}</p>
      <p className={styles.balanceExplain}>
        הכנסות פחות הוצאות, חסכונות והשקעות בתקופה. אינה יתרת חשבון בנק ואינה שווי נכסים.
      </p>
      <dl className={styles.balanceBreakdown}>
        <div>
          <dt>הכנסות</dt>
          <dd>{formatAgorot(totals.income)}</dd>
        </div>
        <div>
          <dt>סך יציאות</dt>
          <dd>{formatAgorot(totals.outgoing)}</dd>
        </div>
      </dl>
      {c ? (
        <p className={styles.comparison} data-tone={comparisonTone("balance", c)}>
          {comparisonText(c)}
        </p>
      ) : null}
    </Card>
  );
}

function AllocationExceptions({ overview }: { overview: ReportOverview }) {
  const rows = overview.allocation.filter((m) => m.state === "deficit" || m.state === "no-income");
  if (rows.length === 0) return null;
  return (
    <ul className={styles.exceptions}>
      {rows.map((m) => (
        <li key={m.monthKey} data-tone={m.state}>
          <strong>{m.labelShort}:</strong>{" "}
          {m.state === "deficit"
            ? `היציאות היו ${m.outgoingPct.toLocaleString("he-IL", { maximumFractionDigits: 1 })}% מההכנסה — גירעון של ${formatAgorot(m.deficit)}`
            : `ללא הכנסה בחודש זה — יצאו ${formatAgorot(m.outgoing)} (הוצאות ${formatAgorot(m.expense)}, חסכונות ${formatAgorot(m.savings)}, השקעות ${formatAgorot(m.investment)})`}
        </li>
      ))}
    </ul>
  );
}