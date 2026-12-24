"use client";

import Link from "next/link";
import { useTransition } from "react";
import type { PreviousMonthBudgetSummary } from "@/lib/finance/monthly-budget-service";
import { dismissPreviousMonthBudgetSummaryAction } from "@/app/actions/monthly-budget";
import { Button } from "@/components/ui/Button/Button";
import { Card } from "@/components/ui/Card/Card";
import styles from "@/components/weekly-budget/PreviousWeekNotification.module.scss";

export function PreviousMonthBudgetSummaryBanner({
  summary,
}: {
  summary: PreviousMonthBudgetSummary;
}) {
  const [pending, startTransition] = useTransition();
  if (!summary) return null;

  const dismiss = () => {
    startTransition(async () => {
      await dismissPreviousMonthBudgetSummaryAction(summary.sourceMonthKey);
    });
  };

  return (
    <Card padding="sm" className={styles.banner} role="status">
      <div className={styles.copy}>
        <p className={styles.title}>סיכום התקציב של החודש שעבר</p>
        <p className={styles.body}>
          {summary.monthLabelHe}: {summary.withinCount} תקציבים בגבולות,{" "}
          {summary.approachingOrUtilizedCount} מנוצלים או קרובים לתקרה,{" "}
          {summary.exceededCount} בחריגה. יעדי חיסכון שהושגו:{" "}
          {summary.savingsCompletedCount}, יעדי השקעה:{" "}
          {summary.investmentCompletedCount}.
        </p>
      </div>
      <div className={styles.actions}>
        <Link
          className={styles.range}
          href={`/budgets?tab=monthly&month=${summary.sourceMonthKey}`}
        >
          צפייה בחודש שעבר
        </Link>
        <Button variant="ghost" size="sm" disabled={pending} onClick={dismiss}>
          סגירה
        </Button>
      </div>
    </Card>
  );
}