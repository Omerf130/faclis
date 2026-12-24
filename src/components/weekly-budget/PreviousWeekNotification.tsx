"use client";

import { useTransition } from "react";
import { formatIlsFromAgorot } from "@/lib/domain/money";
import type { PreviousWeekNotification } from "@/lib/finance/weekly-budget-service";
import { dismissPreviousWeekNotificationAction } from "@/app/actions/weekly-budget";
import { useTransactionDialog } from "@/components/transactions/TransactionDialogProvider";
import { Button } from "@/components/ui/Button/Button";
import { Card } from "@/components/ui/Card/Card";
import styles from "./PreviousWeekNotification.module.scss";

export function PreviousWeekNotificationBanner({
  notification,
  todayISO,
}: {
  notification: PreviousWeekNotification;
  todayISO: string;
}) {
  const { openCreate } = useTransactionDialog();
  const [pending, startTransition] = useTransition();

  if (!notification) return null;

  const week = notification.sourceWeekSundayISO;
  const remainder = notification.remainingAgorot;

  const dismiss = () => {
    startTransition(async () => {
      await dismissPreviousWeekNotificationAction(week);
    });
  };

  const allocate = (kind: "savings" | "investment") => {
    openCreate({
      defaultKind: kind,
      allocateFromWeek: {
        weekSundayISO: week,
        maxAgorot: remainder,
      },
      effectiveDateISO: todayISO,
    });
  };

  return (
    <Card padding="sm" className={styles.banner} role="status">
      <div className={styles.copy}>
        <p className={styles.title}>סיימת את השבוע עם יתרה חיובית!</p>
        <p className={styles.body}>
          נותרו לך{" "}
          <strong className={styles.amount}>
            {formatIlsFromAgorot(remainder)}
          </strong>{" "}
          בתקציב של השבוע שעבר.
        </p>
        <p className={styles.range}>{notification.rangeLabelHe}</p>
      </div>
      <div className={styles.actions}>
        <Button
          variant="secondary"
          size="sm"
          disabled={pending}
          onClick={() => allocate("savings")}
        >
          העברה לחיסכון
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={pending}
          onClick={() => allocate("investment")}
        >
          העברה להשקעה
        </Button>
        <Button variant="ghost" size="sm" disabled={pending} onClick={dismiss}>
          השאר ביתרה הזמינה
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={pending}
          onClick={dismiss}
          aria-label="סגירת ההתראה"
        >
          סגירה
        </Button>
      </div>
    </Card>
  );
}