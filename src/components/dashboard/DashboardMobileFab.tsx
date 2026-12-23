"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/Button/Button";
import { useTransactionDialog } from "@/components/transactions/TransactionDialogProvider";
import styles from "./DashboardMobileFab.module.scss";

export function DashboardMobileFab() {
  const { openCreate } = useTransactionDialog();
  return (
    <div className={styles.wrap}>
      <Button
        variant="primary"
        size="md"
        className={styles.fab}
        onClick={() => openCreate()}
      >
        <Plus size={20} aria-hidden />
        <span>תנועה חדשה</span>
      </Button>
    </div>
  );
}