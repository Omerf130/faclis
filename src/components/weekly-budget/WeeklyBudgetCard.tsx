import Link from "next/link";
import { Wallet } from "lucide-react";
import { formatIlsFromAgorot } from "@/lib/domain/money";
import type { WeeklyBudgetSnapshot } from "@/lib/finance/weekly-budget-service";
import { Card } from "@/components/ui/Card/Card";
import styles from "@/components/dashboard/DashboardView.module.scss";
import cardEmptyStyles from "./WeeklyBudgetCardEmpty.module.scss";

const TEMPORAL_LABEL = {
  current: "שבוע נוכחי",
  past: "שבוע קודם",
  future: "שבוע עתידי",
} as const;

export function WeeklyBudgetCard({ snapshot }: { snapshot: WeeklyBudgetSnapshot }) {
  const { metrics } = snapshot;
  const stateClass =
    metrics.visualState !== "none" ? styles[`weekly_${metrics.visualState}`] : "";

  if (!metrics.configured) {
    return (
      <Card padding="sm" className={[styles.weeklyCard, cardEmptyStyles.emptyCard].join(" ")}>
        <header className={styles.weeklyHeader}>
          <h2 className={styles.weeklyTitle}>תקציב שבועי</h2>
          <span className={styles.weeklyStatus}>{TEMPORAL_LABEL[snapshot.temporal]}</span>
        </header>
        <p className={styles.weeklyRange}>{snapshot.rangeLabelHe}</p>
        <div className={cardEmptyStyles.inner}>
          <WeeklyEmptyIcon />
          <div>
            <p className={cardEmptyStyles.title}>לא הוגדר תקציב לשבוע זה</p>
            <p className={cardEmptyStyles.desc}>
              הגדר תקציב קבוע או מעקב לשבוע הנוכחי — בלי לשנות את הדיווח החודשי.
            </p>
            <Link
              href={`/budgets?week=${snapshot.weekSundayISO}`}
              className={cardEmptyStyles.cta}
            >
              הגדרת תקציב שבועי
            </Link>
          </div>
        </div>
      </Card>
    );
  }

  const remainingDisplay = formatIlsFromAgorot(metrics.remainingAgorot);
  const isNegative = metrics.remainingAgorot < 0;

  return (
    <Card padding="sm" className={[styles.weeklyCard, stateClass].filter(Boolean).join(" ")}>
      <header className={styles.weeklyHeader}>
        <h2 className={styles.weeklyTitle}>תקציב שבועי</h2>
        <span className={styles.weeklyStatus}>{TEMPORAL_LABEL[snapshot.temporal]}</span>
      </header>
      <p className={styles.weeklyRange}>{snapshot.rangeLabelHe}</p>
      <div className={styles.weeklyHero}>
        <span className={styles.weeklyRemainingLabel}>נותר לשבוע</span>
        <p
          className={[
            styles.weeklyRemainingAmount,
            isNegative ? styles.negative : "",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {remainingDisplay}
        </p>
      </div>
      <div
        className={[
          styles.progressTrack,
          styles.progressCompact,
          metrics.visualState !== "none"
            ? styles[`progress_${metrics.visualState}`]
            : "",
        ]
          .filter(Boolean)
          .join(" ")}
        aria-hidden
      >
        <div
          className={styles.progressFill}
          style={{
            width: `${
              metrics.utilizationPercent === null
                ? 0
                : Math.min(100, metrics.utilizationPercent)
            }%`,
          }}
        />
      </div>
      <dl className={styles.weeklyStats}>
        <div>
          <dt>תקציב</dt>
          <dd>{formatIlsFromAgorot(metrics.budgetAgorot)}</dd>
        </div>
        <div>
          <dt>ניצול</dt>
          <dd>
            {metrics.utilizationPercent === null
              ? "—"
              : `${metrics.utilizationPercent}%`}
          </dd>
        </div>
        <div>
          <dt>נוצל</dt>
          <dd>{formatIlsFromAgorot(metrics.consumedAgorot)}</dd>
        </div>
      </dl>
      <Link href={`/budgets?week=${snapshot.weekSundayISO}`}>פרטי תקציב שבועי</Link>
    </Card>
  );
}

function WeeklyEmptyIcon() {
  return (
    <div className={cardEmptyStyles.iconWrap} aria-hidden>
      <Wallet size={18} />
    </div>
  );
}