import type { CSSProperties } from "react";
import Link from "next/link";
import { Wallet } from "lucide-react";
import { formatIlsFromAgorot } from "@/lib/domain/money";
import type { Agorot } from "@/lib/domain/money";
import type {
  GoalPlanRow,
  MonthlyBudgetSnapshot,
} from "@/lib/finance/monthly-budget-service";
import { Card } from "@/components/ui/Card/Card";
import styles from "@/components/dashboard/DashboardView.module.scss";
import emptyStyles from "@/components/weekly-budget/WeeklyBudgetCardEmpty.module.scss";
import {
  EXPENSE_STATUS_LABEL,
  clampBarWidth,
  utilizationLabel,
} from "./expense-status";
import cardStyles from "./DashboardMonthlyBudgetCard.module.scss";

export function DashboardMonthlyBudgetCard({
  snapshot,
}: {
  snapshot: MonthlyBudgetSnapshot;
}) {
  if (!snapshot.hasAnyConfiguration) {
    return (
      <Card
        padding="sm"
        className={[styles.monthlyCard, emptyStyles.emptyCard].join(" ")}
      >
        <header className={styles.weeklyHeader}>
          <h2 className={styles.weeklyTitle}>תקציב חודשי</h2>
          <span className={styles.weeklyStatus}>{snapshot.monthLabelHe}</span>
        </header>
        <div className={emptyStyles.inner}>
          <div className={emptyStyles.iconWrap} aria-hidden>
            <Wallet size={18} />
          </div>
          <div>
            <p className={emptyStyles.title}>לא הוגדר תקציב חודשי</p>
            <p className={emptyStyles.desc}>
              הגדר תקציבי הוצאות ויעדי חיסכון או השקעה לפי קטגוריה.
            </p>
            <Link href="/budgets?tab=monthly" className={emptyStyles.cta}>
              הגדרת תקציב חודשי
            </Link>
          </div>
        </div>
      </Card>
    );
  }

  const o = snapshot.expenseOverview;
  const hasExpenseBudget = snapshot.expenseCategories.some(
    (c) => c.resolved.configured,
  );
  const status = o.overallStatus === "none" ? "within" : o.overallStatus;
  const isNegative = o.remainingAgorot < 0;

  return (
    <Card padding="sm" className={styles.monthlyCard}>
      <header className={styles.weeklyHeader}>
        <h2 className={styles.weeklyTitle}>תקציב חודשי</h2>
        {hasExpenseBudget ? (
          <span
            className={[styles.weeklyStatus, cardStyles[`status_${status}`]]
              .filter(Boolean)
              .join(" ")}
          >
            {EXPENSE_STATUS_LABEL[status]}
          </span>
        ) : null}
      </header>
      <p className={styles.weeklyRange}>{snapshot.monthLabelHe}</p>

      {hasExpenseBudget ? (
        <>
          <div className={styles.weeklyHero}>
            <span className={styles.weeklyRemainingLabel}>
              {isNegative ? "חריגה מתקציבי ההוצאות" : "נותר בתקציבי ההוצאות"}
            </span>
            <p
              className={[
                styles.weeklyRemainingAmount,
                isNegative ? styles.negative : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              {formatIlsFromAgorot(o.remainingAgorot)}
            </p>
          </div>
          <div
            className={[styles.progressTrack, styles.progressCompact].join(" ")}
            aria-hidden
          >
            <div
              className={[styles.progressFill, cardStyles[`fill_${status}`]].join(
                " ",
              )}
              style={{ width: `${clampBarWidth(o.utilizationPercent)}%` }}
            />
          </div>
          <dl className={styles.weeklyStats}>
            <div>
              <dt>תקציב</dt>
              <dd>{formatIlsFromAgorot(o.totalBudgetAgorot)}</dd>
            </div>
            <div>
              <dt>ניצול</dt>
              <dd>{utilizationLabel(o.utilizationPercent)}</dd>
            </div>
            <div>
              <dt>נוצל</dt>
              <dd>{formatIlsFromAgorot(o.actualInBudgetedAgorot)}</dd>
            </div>
          </dl>
        </>
      ) : (
        <p className={styles.weeklyEmpty}>לא הוגדרו תקציבי הוצאות לחודש זה.</p>
      )}

      {snapshot.savingsGoals.length > 0 || snapshot.investmentGoals.length > 0 ? (
        <div className={cardStyles.goalRow}>
          <GoalChip
            label="יעדי חיסכון"
            color="var(--color-savings)"
            goals={snapshot.savingsGoals}
          />
          <GoalChip
            label="יעדי השקעה"
            color="var(--color-investment)"
            goals={snapshot.investmentGoals}
          />
        </div>
      ) : null}

      <Link href="/budgets?tab=monthly">פרטי תקציב חודשי</Link>
    </Card>
  );
}

function GoalChip({
  label,
  color,
  goals,
}: {
  label: string;
  color: string;
  goals: GoalPlanRow[];
}) {
  const style = { "--goal-color": color } as CSSProperties;
  if (goals.length === 0) {
    return (
      <div className={cardStyles.goalChip} style={style}>
        <span>{label}</span>
        <span>לא הוגדר</span>
      </div>
    );
  }
  const goal = goals.reduce((s, g) => s + g.metrics.goalAgorot, 0);
  const actual = goals.reduce((s, g) => s + g.metrics.actualAgorot, 0);
  const achieved = goals.filter((g) => g.metrics.achieved).length;
  const percent = goal > 0 ? Math.round((actual / goal) * 100) : null;
  return (
    <div className={cardStyles.goalChip} style={style}>
      <span>
        {label} · {achieved}/{goals.length} הושגו
      </span>
      <strong>
        {formatIlsFromAgorot(actual as Agorot)} / {formatIlsFromAgorot(goal as Agorot)}
      </strong>
      <div
        className={cardStyles.goalTrack}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent === null ? 0 : Math.min(100, percent)}
      >
        <div
          className={cardStyles.goalFill}
          style={{ width: `${clampBarWidth(percent)}%` }}
        />
      </div>
    </div>
  );
}