"use client";

import { useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Leaf,
  PiggyBank,
  ShoppingCart,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { formatIlsFromAgorot } from "@/lib/domain/money";
import { formatSignedAgorot } from "@/lib/finance/aggregations";
import type { LiveDashboardSnapshot } from "@/lib/finance/live-dashboard";
import type { PreviousWeekNotification } from "@/lib/finance/weekly-budget-service";
import type { WeeklyBudgetSnapshot } from "@/lib/finance/weekly-budget-service";
import type {
  MonthlyBudgetSnapshot,
  PreviousMonthBudgetSummary,
} from "@/lib/finance/monthly-budget-service";
import type { UpcomingRecurringItem } from "@/lib/finance/recurring-service";
import { WeeklyBudgetCard } from "@/components/weekly-budget/WeeklyBudgetCard";
import { PreviousWeekNotificationBanner } from "@/components/weekly-budget/PreviousWeekNotification";
import { DashboardMonthlyBudgetCard } from "@/components/monthly-budget/DashboardMonthlyBudgetCard";
import { PreviousMonthBudgetSummaryBanner } from "@/components/monthly-budget/PreviousMonthBudgetSummary";
import { FinancialMetricCard } from "@/components/ui/FinancialMetricCard/FinancialMetricCard";
import { Card } from "@/components/ui/Card/Card";
import { EmptyState } from "@/components/ui/EmptyState/EmptyState";
import { DashboardSection } from "@/components/dashboard/DashboardSection";
import { DashboardMobileFab } from "@/components/dashboard/DashboardMobileFab";
import { DashboardInstallCard } from "@/components/pwa/DashboardInstallCard";
import { TransactionKindPill } from "@/components/dashboard/TransactionKindPill";
import { IncomeVsExpensesChart } from "@/components/charts/IncomeVsExpensesChart";
import { ExpenseBreakdownChart } from "@/components/charts/ExpenseBreakdownChart";
import { BalanceTrendChart } from "@/components/charts/BalanceTrendChart";
import { TRANSACTION_KIND_COLORS } from "@/lib/domain/transaction-types";
import styles from "./DashboardView.module.scss";


function formatTxDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("he-IL", {
    day: "numeric",
    month: "short",
  }).format(date);
}

function comparisonSubtext(
  current: number,
  previous: number,
  label: string,
): string | undefined {
  if (previous === 0 && current === 0) return undefined;
  if (previous === 0) return `${label} ללא נתונים בחודש הקודם`;
  const delta = Math.round(((current - previous) / Math.abs(previous)) * 100);
  if (delta === 0) return "ללא שינוי מהחודש קודם";
  const dir = delta > 0 ? "עלייה" : "ירידה";
  return `${dir} ${Math.abs(delta)}% מהחודש הקודם`;
}

function GreetingIcon() {
  const [mounted, setMounted] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- hydration guard
  useEffect(() => setMounted(true), []);
  if (!mounted) {
    return <span className={styles.greetingIcon} aria-hidden />;
  }
  return <Leaf size={18} className={styles.greetingIcon} aria-hidden />;
}

export function DashboardView({
  snapshot: data,
  greetingName,
  weeklySnapshot,
  monthlySnapshot,
  previousWeekNotification,
  previousMonthSummary,
  upcomingRecurring,
  todayISO,
}: {
  snapshot: LiveDashboardSnapshot;
  greetingName: string;
  weeklySnapshot: WeeklyBudgetSnapshot;
  monthlySnapshot: MonthlyBudgetSnapshot;
  previousWeekNotification: PreviousWeekNotification;
  previousMonthSummary: PreviousMonthBudgetSummary;
  upcomingRecurring: UpcomingRecurringItem[];
  todayISO: string;
}) {
  const availableDisplay = formatIlsFromAgorot(data.totals.availableAgorot);
  const expenseTotalDisplay = formatIlsFromAgorot(data.totals.expense);
  const isNegativeAvailable = data.totals.availableAgorot < 0;

  return (
    <>
      <div className={styles.dashboard}>
        <header className={styles.hero}>
          <div className={styles.heroText}>
            <h1 className={styles.greeting}>
              <GreetingIcon />
              שלום, {greetingName}
            </h1>
            <p className={styles.heroSub}>
              סקירה לחודש {data.monthLabel}
            </p>
          </div>
        </header>

        <DashboardInstallCard />

        <PreviousWeekNotificationBanner
          notification={previousWeekNotification}
          todayISO={todayISO}
        />
        <PreviousMonthBudgetSummaryBanner summary={previousMonthSummary} />

        <Card padding="sm" className={styles.balanceCard}>
          <div className={styles.balanceGlow} aria-hidden />
          <div className={styles.balanceInner}>
            <p className={styles.balanceLabel}>יתרה חודשית זמינה</p>
            <p
              className={[
                styles.balanceAmount,
                isNegativeAvailable ? styles.balanceNegative : "",
              ]
                .filter(Boolean)
                .join(" ")}
              aria-live="polite"
              title="הכנסות פחות הוצאות, חיסכון והשקעות — לא יתרת בנק"
            >
              {availableDisplay}
            </p>
            <div className={styles.balanceMeta}>
              {data.availableIncomePercent !== null ? (
                <span>{data.availableIncomePercent}% מההכנסה</span>
              ) : (
                <span>אין הכנסות בחודש</span>
              )}
              {data.availableChangePercent !== null ? (
                <span className={styles.balanceDelta}>
                  {data.availableChangePercent > 0 ? (
                    <ArrowUpRight size={14} aria-hidden />
                  ) : (
                    <ArrowDownLeft size={14} aria-hidden />
                  )}
                  {Math.abs(data.availableChangePercent)}% מחודש קודם
                </span>
              ) : null}
            </div>
          </div>
        </Card>

        <div className={styles.metrics}>
          <FinancialMetricCard
            kind="income"
            compact
            amountDisplay={formatIlsFromAgorot(data.totals.income)}
            icon={<Wallet size={16} />}
            subtext={comparisonSubtext(
              data.totals.income,
              data.previousTotals.income,
              "הכנסות",
            )}
          />
          <FinancialMetricCard
            kind="expense"
            compact
            amountDisplay={formatIlsFromAgorot(data.totals.expense)}
            icon={<ShoppingCart size={16} />}
            subtext={comparisonSubtext(
              data.totals.expense,
              data.previousTotals.expense,
              "הוצאות",
            )}
          />
          <FinancialMetricCard
            kind="savings"
            compact
            amountDisplay={formatIlsFromAgorot(data.totals.savings)}
            icon={<PiggyBank size={16} />}
            subtext={comparisonSubtext(
              data.totals.savings,
              data.previousTotals.savings,
              "חסכונות",
            )}
          />
          <FinancialMetricCard
            kind="investment"
            compact
            amountDisplay={formatIlsFromAgorot(data.totals.investment)}
            icon={<TrendingUp size={16} />}
            subtext={comparisonSubtext(
              data.totals.investment,
              data.previousTotals.investment,
              "השקעות",
            )}
          />
        </div>

        <WeeklyBudgetCard snapshot={weeklySnapshot} />

        <DashboardMonthlyBudgetCard snapshot={monthlySnapshot} />

        <DashboardSection
          title="הכנסות מול הוצאות"
          subtitle="6 חודשים"
          className={styles.barsSection}
        >
          <IncomeVsExpensesChart data={data.seriesSixMonth} />
        </DashboardSection>

        <DashboardSection
          title="התפלגות הוצאות"
          className={styles.donutSection}
        >
          <ExpenseBreakdownChart
            slices={data.expenseBreakdown}
            totalDisplay={expenseTotalDisplay}
          />
        </DashboardSection>

        <DashboardSection
          title="מגמת יתרה חודשית"
          subtitle="יתרה זמינה"
          className={styles.trendSection}
        >
          <BalanceTrendChart data={data.seriesSixMonth} />
        </DashboardSection>

        <DashboardSection
          title="תנועות אחרונות"
          subtitle={data.monthLabel}
          href="/transactions"
          linkLabel="לכל התנועות"
          className={styles.recentSection}
        >
          {data.recentTransactions.length === 0 ? (
            <p className={styles.emptyMonth}>אין תנועות שהושלמו בחודש זה.</p>
          ) : (
            <>
              <table className={styles.txTable}>
                <thead>
                  <tr>
                    <th scope="col">תאריך</th>
                    <th scope="col">תיאור</th>
                    <th scope="col">קטגוריה</th>
                    <th scope="col">סוג</th>
                    <th scope="col">סכום</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentTransactions.map((tx) => (
                    <tr key={tx.id}>
                      <td>{formatTxDate(tx.effectiveDateISO)}</td>
                      <td>{tx.description}</td>
                      <td>{tx.categoryNameHe}</td>
                      <td>
                        <TransactionKindPill kind={tx.kind} />
                      </td>
                      <td
                        className={styles.amount}
                        style={{ color: TRANSACTION_KIND_COLORS[tx.kind] }}
                      >
                        {formatSignedAgorot(tx.amountAgorot, tx.kind)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul className={styles.txMobileList}>
                {data.recentTransactions.map((tx) => (
                  <li key={tx.id} className={styles.txMobileItem}>
                    <div className={styles.txMobileMain}>
                      <span className={styles.txMobileDesc}>{tx.description}</span>
                      <span
                        className={styles.amount}
                        style={{ color: TRANSACTION_KIND_COLORS[tx.kind] }}
                      >
                        {formatSignedAgorot(tx.amountAgorot, tx.kind)}
                      </span>
                    </div>
                    <div className={styles.txMobileMeta}>
                      <span>{formatTxDate(tx.effectiveDateISO)}</span>
                      <TransactionKindPill kind={tx.kind} />
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </DashboardSection>

        <DashboardSection
          title="תנועות קבועות בקרוב"
          href="/recurring"
          linkLabel="לקבועות"
          className={styles.recurringSection}
        >
          {upcomingRecurring.length === 0 ? (
            <EmptyState
              title="אין תנועות קבועות קרובות"
              description="הגדירו תנועות קבועות כדי לראות כאן את המועדים הקרובים."
            />
          ) : (
            <ul className={styles.recurringList}>
              {upcomingRecurring.map((item) => (
                <li key={item.key} className={styles.recurringItem}>
                  <span
                    className={styles.recurringDot}
                    style={{ background: TRANSACTION_KIND_COLORS[item.kind] }}
                    aria-hidden
                  />
                  <div className={styles.recurringMain}>
                    <span className={styles.txMobileDesc}>{item.description}</span>
                    <span className={styles.recurringMeta}>
                      {formatTxDate(item.scheduledDateISO)}
                      {item.pending ? (
                        <span className={styles.recurringPending}>ממתין לאישור</span>
                      ) : null}
                    </span>
                  </div>
                  <span
                    className={styles.amount}
                    style={{ color: TRANSACTION_KIND_COLORS[item.kind] }}
                  >
                    {formatSignedAgorot(item.amountAgorot, item.kind)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </DashboardSection>
      </div>
      <DashboardMobileFab />
    </>
  );
}