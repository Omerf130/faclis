import type { ReactNode } from "react";
import { Card } from "@/components/ui/Card/Card";
import type { MetricKey } from "@/lib/reports/report-aggregation";
import type { ReportOverview } from "@/lib/reports/report-service";
import { averageText, comparisonText, comparisonTone, formatAgorot, type ComparisonTone } from "@/lib/reports/report-format";
import styles from "./ReportsView.module.scss";

type CardHeading = { label: string; icon: ReactNode };

export function ValueCard({ label, icon, metric, value, note, comparison, tone }: CardHeading & {
  metric?: MetricKey;
  value: string;
  note: string;
  comparison?: string;
  tone?: ComparisonTone;
}) {
  return (
    <Card padding="sm" className={styles.metricCard} data-kind={metric}>
      <div className={styles.metricHead}>
        <span className={styles.metricIcon} aria-hidden>{icon}</span>
        <h3 className={styles.metricLabel}>{label}</h3>
      </div>
      <p className={styles.metricAmount}>{value}</p>
      <p className={styles.metricSub}>{note}</p>
      {comparison && <p className={styles.comparison} data-tone={tone ?? "neutral"}>{comparison}</p>}
    </Card>
  );
}

export function MetricCard({ overview, metric, ...heading }: CardHeading & {
  overview: ReportOverview;
  metric: MetricKey;
}) {
  const c = overview.comparison?.hasData ? overview.comparison.metrics[metric] : null;
  return (
    <ValueCard
      {...heading}
      metric={metric}
      value={formatAgorot(overview.totals[metric])}
      note={averageText(overview.averages, metric)}
      comparison={c ? comparisonText(c) : "אין נתוני השוואה"}
      tone={c ? comparisonTone(metric, c) : "neutral"}
    />
  );
}

export function ChartCard({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <Card className={styles.chartCard}>
      <div className={styles.chartHead}>
        <h2 className={styles.chartTitle}>{title}</h2>
        <p className={styles.chartNote}>{note}</p>
      </div>
      {children}
    </Card>
  );
}
