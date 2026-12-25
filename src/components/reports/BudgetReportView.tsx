import type { ReactNode } from "react";
import { Gauge, PiggyBank, Scale, ShoppingCart, TrendingUp, Wallet } from "lucide-react";
import { EXPENSE_STATUS_LABEL, utilizationLabel } from "@/components/monthly-budget/expense-status";
import { Card } from "@/components/ui/Card/Card";
import type { BudgetReport } from "@/lib/reports/budget-report";
import { formatAgorot } from "@/lib/reports/report-format";
import { BudgetHistoryChart } from "./charts/BudgetHistoryChart";
import shared from "./ReportsView.module.scss";
import styles from "./BudgetReportView.module.scss";

type Monthly = BudgetReport["monthly"];
type Month = Monthly["months"][number];
type Weekly = BudgetReport["weekly"];
type Week = Weekly["completed"][number];

function amount(value: number) {
  return <bdi dir="ltr">{formatAgorot(value)}</bdi>;
}

function budget(value: Month | Weekly | Week | Monthly) {
  return value.configured ? amount(value.budgetAgorot) : "ללא תקציב";
}

function remaining(value: { configured: boolean; remainingAgorot: number }) {
  if (!value.configured) return "—";
  return value.remainingAgorot < 0
    ? <span className={styles.over}>חריגה {amount(-value.remainingAgorot)}</span>
    : amount(value.remainingAgorot);
}

function utilization(value: Monthly | Month | Monthly["categories"][number] | Weekly | Week) {
  if (!value.configured) return "—";
  const status = value.remainingAgorot < 0 ? "exceeded" : "visualState" in value ? value.visualState : value.status;
  return (
    <span className={styles.utilization} data-status={status}>
      <bdi dir="ltr">{utilizationLabel(value.utilizationPercent)}</bdi>
      {"status" in value && <small>{EXPENSE_STATUS_LABEL[value.remainingAgorot < 0 ? "exceeded" : value.status]}</small>}
    </span>
  );
}

function monthLabel(month: Month) {
  return (
    <span className={shared.monthCell}>
      {month.label}
      {month.periodStatus !== "complete" && (
        <span className={shared.statusChip}>{month.periodStatus === "current" ? "חודש נוכחי" : "חודש חלקי"}</span>
      )}
    </span>
  );
}

function History({ columns, rows }: {
  columns: string[];
  rows: { id: string; label: ReactNode; cells: ReactNode[] }[];
}) {
  return (
    <div className={styles.history}>
      <table className={shared.table}>
        <thead><tr>{columns.map((title) => <th key={title} scope="col">{title}</th>)}</tr></thead>
        <tbody>
          {rows.map(({ id, label, cells }) => (
            <tr key={id}>
              <th scope="row">{label}</th>
              {cells.map((cell, i) => (
                <td key={columns[i + 1]}>
                  <span className={styles.mobileLabel} aria-hidden>{columns[i + 1]}</span>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Counts({ data, periods }: { data: Monthly | Weekly; periods: string }) {
  return (
    <p className={styles.counts}>
      <span>{periods} מתוקצבים שהסתיימו בטווח:</span>
      <strong>{data.within} במסגרת התקציב</strong>
      <strong className={data.over > 0 ? styles.over : undefined}>{data.over} בחריגה</strong>
    </p>
  );
}

function MonthlySummary({ data }: { data: Monthly }) {
  const metrics = [
    { label: "סך תקציבי ההוצאות", value: budget(data), icon: Wallet },
    { label: "הוצאות בקטגוריות מתוקצבות", value: amount(data.actualAgorot), icon: ShoppingCart, kind: "expense" },
    { label: "יתרה או חריגה", value: remaining(data), icon: Scale },
    { label: "ניצול התקציב", value: utilization(data), icon: Gauge },
  ];
  return (
    <section className={styles.section}>
      <h2 className={shared.chartTitle}>תקציבי הוצאות חודשיים</h2>
      <div className={`${shared.metricGrid} ${styles.metrics}`}>
        {metrics.map(({ label, value, kind, icon: Icon }) => (
          <Card key={label} padding="sm" className={shared.metricCard} data-kind={kind}>
            <div className={shared.metricHead}>
              <span className={shared.metricIcon}><Icon size={17} aria-hidden /></span>
              <h3 className={shared.metricLabel}>{label}</h3>
            </div>
            <p className={styles.value}>{value}</p>
          </Card>
        ))}
      </div>
      <p className={shared.metricLabel}>הוצאות מחוץ לתקציב: <strong>{amount(data.outsideAgorot)}</strong></p>
      <Counts data={data} periods="חודשים" />
      {data.months.some((m) => m.periodStatus !== "complete") && (
        <p className={shared.chartNote}>
          בחודשים חלקיים ובחודש הנוכחי מוצגות רק התנועות בטווח שחלף מול מלוא התקציב והיעדים.
          חודשים אלה אינם נכללים בספירת התוצאות.
        </p>
      )}
    </section>
  );
}

function MonthlyHistory({ data }: { data: Monthly }) {
  return (
    <Card className={shared.summaryCard} padding="sm">
      <h2 className={shared.chartTitle}>תקציב מול הוצאות לפי חודש</h2>
      {(data.budgetAgorot > 0 || data.actualAgorot > 0 || data.outsideAgorot > 0) && (
        <BudgetHistoryChart data={data.months.map((m) => ({
          name: m.labelShort + (m.periodStatus === "complete" ? "" : " (חלקי)"),
          budget: m.configured ? m.budgetAgorot : null,
          spent: m.configured ? m.actualAgorot : null,
          outside: m.outsideAgorot,
        }))} />
      )}
      <History
        columns={["חודש", "תקציב", "בקטגוריות מתוקצבות", "מחוץ לתקציב", "יתרה / חריגה", "ניצול"]}
        rows={[...data.months].reverse().map((m) => ({
          id: m.monthKey,
          label: monthLabel(m),
          cells: [budget(m), m.configured ? amount(m.actualAgorot) : "—", amount(m.outsideAgorot), remaining(m), utilization(m)],
        }))}
      />
    </Card>
  );
}

function CategoryHistory({ data }: { data: Monthly }) {
  return (
    <Card className={shared.summaryCard} padding="sm">
      <h2 className={shared.chartTitle}>ביצועים לפי קטגוריה</h2>
      {data.categories.length === 0 ? (
        <p className={shared.chartNote}>לא הוגדרו תקציבי הוצאות בתקופה זו.</p>
      ) : (
        <History
          columns={["קטגוריה", "תקציב", "הוצאות", "יתרה / חריגה", "ניצול", "חודשים מתוקצבים", "חודשים מלאים בחריגה"]}
          rows={data.categories.map((c) => ({
            id: c.categoryId,
            label: <>{c.nameHe}{c.archived && <small> (בארכיון)</small>}</>,
            cells: [amount(c.budgetAgorot), amount(c.actualAgorot), remaining(c), utilization(c), c.applicableMonths, c.completedOver],
          }))}
        />
      )}
    </Card>
  );
}

function Goals({ data, kind }: { data: Monthly; kind: "savings" | "investment" }) {
  const goal = data[kind];
  const Icon = kind === "savings" ? PiggyBank : TrendingUp;
  return (
    <Card className={`${shared.metricCard} ${styles.section}`} data-kind={kind} padding="sm">
      <div className={shared.metricHead}>
        <span className={shared.metricIcon}><Icon size={17} aria-hidden /></span>
        <h2 className={shared.chartTitle}>{kind === "savings" ? "יעדי חיסכון" : "יעדי השקעה"}</h2>
      </div>
      {goal.configured ? (
        <>
          <p className={styles.value}>
            {amount(goal.actualAgorot)} מתוך {amount(goal.goalAgorot)} · <bdi dir="ltr">{utilizationLabel(goal.completionPercent)}</bdi>
          </p>
          <p className={shared.metricLabel}>
            {goal.completedMonths
              ? `כל היעדים הושגו ב־${goal.achievedMonths} מתוך ${goal.completedMonths} חודשים מלאים עם יעדים.`
              : "אין חודשים מלאים עם יעדים בטווח."}
          </p>
          <details className={styles.details}>
            <summary>הפקדות בקטגוריות עם יעד לפי חודש</summary>
            <History
              columns={["חודש", "יעד", "הפקדות", "השלמה", "כל היעדים הושגו"]}
              rows={data.months.filter((m) => m[kind].configured).reverse().map((m) => ({
                id: m.monthKey,
                label: monthLabel(m),
                cells: [
                  amount(m[kind].goalAgorot), amount(m[kind].actualAgorot),
                  <bdi dir="ltr" key="percent">{utilizationLabel(m[kind].completionPercent)}</bdi>,
                  m.periodStatus !== "complete" ? "—" : m[kind].achieved ? "כן" : "לא",
                ],
              }))}
            />
          </details>
        </>
      ) : <p className={shared.chartNote}>לא הוגדרו יעדים בתקופה זו.</p>}
    </Card>
  );
}

function weekDate(iso: string) {
  return iso.split("-").reverse().join(".");
}

function WeekHistory({ weeks }: { weeks: Week[] }) {
  return (
    <History
      columns={["שבוע", "תקציב", "יציאות משויכות", "יתרה / חריגה", "ניצול"]}
      rows={[...weeks].reverse().map((w) => ({
        id: w.startISO,
        label: (
          <span className={shared.monthCell}>
            <bdi dir="ltr">{weekDate(w.startISO)} – {weekDate(w.endISO)}</bdi>
            {w.current && <span className={shared.statusChip}>שבוע נוכחי</span>}
            {w.boundary && <span className={shared.statusChip}>חלק מהשבוע בטווח</span>}
          </span>
        ),
        cells: [budget(w), amount(w.assignedAgorot), remaining(w), utilization(w)],
      }))}
    />
  );
}

function WeeklyHistory({ data }: { data: Weekly }) {
  return (
    <Card className={shared.summaryCard} padding="sm">
      <h2 className={shared.chartTitle}>תקציבים שבועיים</h2>
      <p className={shared.chartNote}>
        הסיכום כולל רק שבועות מתוקצבים שהסתיימו ונכללים במלואם בטווח, מיום ראשון עד שבת.
        היציאות כוללות הוצאות, חסכונות והשקעות ששויכו במפורש לשבוע, גם אם תאריך התנועה מחוץ לטווח.
        אין לחבר אותן להוצאות החודשיות.
      </p>
      {data.configured && (
        <dl className={styles.weekTotals}>
          <div><dt>תקציב</dt><dd>{budget(data)}</dd></div>
          <div><dt>יציאות משויכות</dt><dd>{amount(data.consumedAgorot)}</dd></div>
          <div><dt>יתרה / חריגה</dt><dd>{remaining(data)}</dd></div>
          <div><dt>ניצול</dt><dd>{utilization(data)}</dd></div>
        </dl>
      )}
      {data.configured ? <Counts data={data} periods="שבועות" /> : (
        <p className={shared.metricLabel}>אין שבועות מלאים שהסתיימו עם תקציב בטווח זה.</p>
      )}
      {data.completed.length > 0 && (
        <details className={styles.details} open={data.completed.length <= 12}>
          <summary>שבועות מלאים שהסתיימו ({data.completed.length})</summary>
          <WeekHistory weeks={data.completed} />
        </details>
      )}
      {data.incomplete.length > 0 && (
        <>
          <h3 className={shared.chartTitle}>שבועות שלא נכללו בסיכום</h3>
          <p className={shared.chartNote}>מוצגים כל השיוכים שנרשמו עד היום לכל שבוע, ללא התאמה למספר הימים בטווח.</p>
          <WeekHistory weeks={data.incomplete} />
        </>
      )}
    </Card>
  );
}

export function BudgetReportView({ report }: { report: BudgetReport }) {
  return (
    <>
      <MonthlySummary data={report.monthly} />
      <MonthlyHistory data={report.monthly} />
      <CategoryHistory data={report.monthly} />
      <div className={shared.chartGrid}>
        <Goals data={report.monthly} kind="savings" />
        <Goals data={report.monthly} kind="investment" />
      </div>
      <WeeklyHistory data={report.weekly} />
    </>
  );
}
