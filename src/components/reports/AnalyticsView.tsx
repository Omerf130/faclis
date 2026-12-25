import { ArrowDown, ArrowUp, Layers, Percent, PiggyBank, ShoppingCart, TrendingUp, Wallet } from "lucide-react";
import { compareMetric, depositHistory, deposits, elapsedExtremes, type expenseSources } from "@/lib/reports/report-aggregation";
import { comparisonText, formatAgorot } from "@/lib/reports/report-format";
import type { ReportDetails, ReportOverview } from "@/lib/reports/report-service";
import { TRANSACTION_KIND_LABELS_PLURAL } from "@/lib/domain/transaction-types";
import { CategoryAnalysis } from "./CategoryAnalysis";
import { ChartCard, MetricCard, ValueCard } from "./ReportCards";
import { AnalyticsChart } from "./charts/AnalyticsChart";
import styles from "./ReportsView.module.scss";
import ui from "./Analytics.module.scss";

type Props = {
  overview: ReportOverview;
  details: Extract<ReportDetails, { tab: "income" | "expenses" | "savings" }>;
};

export function AnalyticsView({ overview, details }: Props) {
  const { totals, buckets, period } = overview;
  if (details.tab === "savings") {
    return (
      <>
        <DepositSummary overview={overview} />
        <CategoryAnalysis kind="savings" range={period.range} categories={details.savings} />
        <CategoryAnalysis kind="investment" range={period.range} categories={details.investment} />
      </>
    );
  }
  const kind = details.tab === "income" ? "income" : "expense";
  const label = TRANSACTION_KIND_LABELS_PLURAL[kind];
  const extremes = elapsedExtremes(buckets, kind);
  return (
    <>
      <section className={ui.metrics} aria-label={`סיכום ${label}`}>
        <MetricCard
          overview={overview} metric={kind}
          label={kind === "income" ? "סך הכנסות" : "סך הוצאות צרכניות"}
          icon={kind === "income" ? <Wallet size={18} /> : <ShoppingCart size={18} />}
        />
        {extremes && (["highest", "lowest"] as const).map((key) => {
          const month = extremes[key];
          return (
            <ValueCard
              key={key} metric={kind}
              icon={key === "highest" ? <ArrowUp size={17} /> : <ArrowDown size={17} />}
              label={`${label} חודשיות ${key === "highest" ? "מרביות" : "מזעריות"}`}
              value={formatAgorot(month[kind])}
              note={`${month.label}${month.status === "complete" ? "" : " · חודש חלקי"}`}
            />
          );
        })}
      </section>
      {!totals[kind] && <p className={styles.chartNote}>לא נרשמו {label} בתקופה שנבחרה.</p>}
      <CategoryAnalysis
        kind={kind}
        categories={details.categories}
        range={period.range}
        trend={totals[kind] > 0 && (
          <ChartCard title={`${label} לפי חודש`} note={kind === "expense" ? "הוצאות צרכניות בלבד, ללא הפקדות לחיסכון ולהשקעות" : "סך ההכנסות שנרשמו בכל חודש בטווח"}>
            <AnalyticsChart mode={kind} points={buckets.filter((b) => b.status !== "future").map((b) => ({
              label: b.labelShort, partial: b.status !== "complete", first: b[kind],
            }))} />
          </ChartCard>
        )}
        afterCharts={details.tab === "expenses" && totals.expense > 0 && <ExpenseSources sources={details.sources} />}
      />
    </>
  );
}

function ExpenseSources({ sources }: { sources: ReturnType<typeof expenseSources> }) {
  return (
    <ChartCard title="הוצאות לפי מקור הרישום" note="החלוקה מבוססת על קישור למופע של תנועה קבועה, ללא קשר לגובה הסכום">
      <div className={ui.sources} aria-hidden>
        <span style={{ width: `${sources.recurringShare}%` }} />
      </div>
      <ul className={ui.sourceLabels}>
        <li>מתנועות קבועות · <bdi>{formatAgorot(sources.recurring)}</bdi> ({sources.recurringShare}%)</li>
        <li>הוצאות אחרות · <bdi>{formatAgorot(sources.other)}</bdi> ({sources.otherShare}%)</li>
      </ul>
    </ChartCard>
  );
}

function DepositSummary({ overview }: { overview: ReportOverview }) {
  const { combined, rate } = deposits(overview.totals);
  const prior = overview.comparison?.hasData ? deposits(overview.comparison.totals) : null;
  const points = depositHistory(overview.buckets);
  return (
    <>
      <section className={ui.metrics} aria-label="הפקדות בתקופה">
        <MetricCard overview={overview} metric="savings" label="הפקדות לחיסכון" icon={<PiggyBank size={18} />} />
        <MetricCard overview={overview} metric="investment" label="הפקדות להשקעות" icon={<TrendingUp size={18} />} />
        <ValueCard
          icon={<Layers size={17} />} label="סך ההפקדות" value={formatAgorot(combined)}
          note="חיסכון והשקעות יחד"
          comparison={prior ? comparisonText(compareMetric(combined, prior.combined)) : "אין נתוני השוואה"}
        />
        <ValueCard
          icon={<Percent size={17} />} label="שיעור ההפקדות" value={rate === null ? "—" : `${rate}%`}
          note={rate === null ? "לא נרשמה הכנסה בתקופה, לכן אין שיעור לחישוב" : "סך ההפקדות מתוך ההכנסות"}
          comparison={prior?.rate != null ? `בתקופת ההשוואה: ${prior.rate}%` : "אין הכנסה בתקופת ההשוואה"}
        />
      </section>
      {combined === 0 ? <p className={styles.chartNote}>לא נרשמו הפקדות בטווח הדוח.</p> : (
        <>
          <div className={styles.chartGrid}>
            <ChartCard title="הפקדות חודשיות" note="סכומים שנרשמו בטווח הדוח">
              <AnalyticsChart mode="monthly" points={points.map((p) => ({
                label: p.label, partial: p.partial, first: p.savings, second: p.investment,
              }))} />
            </ChartCard>
            <ChartCard title="הפקדות מצטברות" note="מתחילת הטווח שנבחר בלבד · לא שווי נכסים או תשואה">
              <AnalyticsChart mode="cumulative" points={points.map((p) => ({
                label: p.label, partial: p.partial, first: p.cumulativeSavings, second: p.cumulativeInvestment,
              }))} />
            </ChartCard>
          </div>
          <ChartCard title="שיעור ההפקדות מההכנסות" note="ביחס להכנסה שנרשמה בכל חודש בטווח">
            <AnalyticsChart mode="rate" points={points.map((p) => ({
              label: p.label, partial: p.partial, first: p.savingsRate, second: p.investmentRate, combined: p.rate,
            }))} />
          </ChartCard>
        </>
      )}
    </>
  );
}
