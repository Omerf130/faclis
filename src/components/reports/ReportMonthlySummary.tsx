import Link from "next/link";
import { Card } from "@/components/ui/Card/Card";
import type { BucketStatus, ReportMonthBucket, ReportTotals } from "@/lib/reports/report-aggregation";
import { formatAgorot } from "@/lib/reports/report-format";
import { appendReportingMonthToHref } from "@/lib/dates/reporting-month";
import styles from "./ReportsView.module.scss";

const STATUS_LABEL: Record<BucketStatus, string | null> = {
  complete: null,
  partial: "חודש חלקי",
  current: "חודש נוכחי — עד היום",
  future: "עתידי",
};

const COLUMNS = [
  { key: "income", label: "הכנסות" },
  { key: "expense", label: "הוצאות" },
  { key: "savings", label: "חסכונות" },
  { key: "investment", label: "השקעות" },
  { key: "balance", label: "יתרה" },
] as const;

function amountCell(totals: ReportTotals, key: (typeof COLUMNS)[number]["key"], future: boolean) {
  if (future) return "—";
  return formatAgorot(totals[key]);
}

function balanceTone(v: number) {
  return v > 0 ? "positive" : v < 0 ? "negative" : "neutral";
}

export function ReportMonthlySummary({
  buckets,
  totals,
}: {
  buckets: ReportMonthBucket[];
  totals: ReportTotals;
}) {
  return (
    <Card className={styles.summaryCard}>
      <div className={styles.chartHead}>
        <h2 className={styles.chartTitle}>סיכום חודשי</h2>
        <p className={styles.chartNote}>לחיצה על חודש פותחת את התנועות שלו</p>
      </div>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">חודש</th>
              {COLUMNS.map((c) => (
                <th key={c.key} scope="col">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {buckets.map((b) => {
              const future = b.status === "future";
              return (
                <tr key={b.monthKey} data-status={b.status}>
                  <th scope="row">
                    <MonthLink bucket={b} />
                  </th>
                  {COLUMNS.map((c) => (
                    <td
                      key={c.key}
                      className={styles.num}
                      data-col={c.key}
                      data-tone={c.key === "balance" && !future ? balanceTone(b.balance) : undefined}
                    >
                      {amountCell(b, c.key, future)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">סה״כ לתקופה</th>
              {COLUMNS.map((c) => (
                <td
                  key={c.key}
                  className={styles.num}
                  data-col={c.key}
                  data-tone={c.key === "balance" ? balanceTone(totals.balance) : undefined}
                >
                  {formatAgorot(totals[c.key])}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>

      <ul className={styles.summaryCards}>
        {buckets.map((b) => {
          const future = b.status === "future";
          return (
            <li key={b.monthKey} className={styles.summaryItem} data-status={b.status}>
              <MonthLink bucket={b} />
              <dl>
                {COLUMNS.map((c) => (
                  <div key={c.key} data-col={c.key}>
                    <dt>{c.label}</dt>
                    <dd data-tone={c.key === "balance" && !future ? balanceTone(b.balance) : undefined}>
                      {amountCell(b, c.key, future)}
                    </dd>
                  </div>
                ))}
              </dl>
            </li>
          );
        })}
        <li className={styles.summaryItem} data-total>
          <span className={styles.monthName}>סה״כ לתקופה</span>
          <dl>
            {COLUMNS.map((c) => (
              <div key={c.key} data-col={c.key}>
                <dt>{c.label}</dt>
                <dd data-tone={c.key === "balance" ? balanceTone(totals.balance) : undefined}>
                  {formatAgorot(totals[c.key])}
                </dd>
              </div>
            ))}
          </dl>
        </li>
      </ul>
    </Card>
  );
}

function MonthLink({ bucket }: { bucket: ReportMonthBucket }) {
  const status = STATUS_LABEL[bucket.status];
  const content = (
    <>
      <span className={styles.monthName}>{bucket.label}</span>
      {status ? <span className={styles.statusChip}>{status}</span> : null}
    </>
  );
  if (bucket.status === "future") return <span className={styles.monthCell}>{content}</span>;
  return (
    <Link
      href={appendReportingMonthToHref("/transactions", bucket.monthKey)}
      className={styles.monthCell}
    >
      {content}
    </Link>
  );
}