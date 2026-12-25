"use client";

import { useState, type ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { CategoryIcon } from "@/lib/icons/category-icons";
import { TRANSACTION_KIND_LABELS_PLURAL, type TransactionKind } from "@/lib/domain/transaction-types";
import type { CategoryPerformance } from "@/lib/reports/report-aggregation";
import { comparisonTone, formatAgorot, formatSignedDifference } from "@/lib/reports/report-format";
import type { DateRange } from "@/lib/reports/report-period";
import { useChartTheme } from "@/components/charts/chart-theme";
import { ReportTransactionsDialog } from "./ReportTransactionsDialog";
import { ChartCard } from "./ReportCards";
import styles from "./ReportsView.module.scss";
import ui from "./Analytics.module.scss";

type Props = {
  kind: TransactionKind;
  categories: CategoryPerformance[];
  range: DateRange;
  trend?: ReactNode;
  afterCharts?: ReactNode;
};

export function CategoryAnalysis({ kind, categories, range, trend, afterCharts }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const palette = useChartTheme();
  const colors = [palette[kind], palette.savings, palette.investment, palette.axis,
    kind === "expense" ? palette.income : palette.expense];
  const label = TRANSACTION_KIND_LABELS_PLURAL[kind];
  const active = categories.filter((row) => row.count > 0);
  return (
    <>
      {trend && (
        <div className={styles.chartGrid}>
          {trend}
          <ChartCard title={`התפלגות ${label} לפי קטגוריה`} note="לחיצה על קטגוריה מציגה את התנועות בטווח הדוח">
            <div className={ui.distribution}>
              {active.map((row, i) => (
                <button key={row.categoryId} type="button" onClick={() => setSelected(row.categoryId)} aria-haspopup="dialog">
                  <span>{row.nameHe}{row.archived && " (בארכיון)"}</span>
                  <bdi>{row.share}%</bdi>
                  <span className={ui.track} aria-hidden>
                    <span style={{ width: `${row.share}%`, backgroundColor: colors[i % colors.length] }} />
                  </span>
                </button>
              ))}
            </div>
          </ChartCard>
        </div>
      )}
      {afterCharts}
      <ChartCard title={`פירוט ${label} לפי קטגוריה`} note="לפי סכום בתקופה, מהגבוה לנמוך · בחרו קטגוריה לצפייה בתנועות">
        {!categories.length && <p className={styles.chartNote}>אין תנועות מסוג זה בתקופות שנבחרו.</p>}
        <ol className={ui.breakdown}>
          {categories.map(({ categoryId, nameHe, archived, iconKey, comparison: c, share, count }, index) => (
            <li key={categoryId}>
              <button type="button" onClick={() => setSelected(categoryId)} aria-haspopup="dialog">
                <span className={ui.rank}>{index + 1}</span>
                <CategoryIcon iconKey={iconKey} size={17} />
                <span>{nameHe}{archived && " (בארכיון)"}</span>
                <ChevronLeft size={15} aria-hidden />
              </button>
              <dl>
                <div>
                  <dt>סכום</dt>
                  <dd data-kind={kind}><bdi>{formatAgorot(c.current)}</bdi></dd>
                </div>
                <div><dt>חלק יחסי</dt><dd>{share === null ? "—" : `${share}%`}</dd></div>
                <div><dt>תנועות</dt><dd>{count}</dd></div>
                <div><dt>בתקופה הקודמת</dt><dd><bdi>{formatAgorot(c.previous)}</bdi></dd></div>
                <div>
                  <dt>שינוי</dt>
                  <dd data-tone={comparisonTone(kind, c)}>
                    <bdi dir="ltr">{formatSignedDifference(c.difference)}</bdi>{" "}
                    {c.percent === null ? "· פעילות חדשה" : <bdi dir="ltr">({c.percent > 0 ? "+" : ""}{c.percent}%)</bdi>}
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ol>
      </ChartCard>
      {selected && (
        <ReportTransactionsDialog categoryId={selected} kind={kind} range={range} onClose={() => setSelected(null)} />
      )}
    </>
  );
}
