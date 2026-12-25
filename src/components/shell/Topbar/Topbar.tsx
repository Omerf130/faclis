"use client";

import { Plus } from "lucide-react";
import { usePathname } from "next/navigation";
import { getPageTitle } from "@/config/navigation";
import { Button } from "@/components/ui/Button/Button";
import { MonthSelector } from "@/components/shell/MonthSelector/MonthSelector";
import { MobileNavTrigger } from "@/components/shell/MobileNav/MobileNavTrigger";
import { ThemeToggle } from "@/components/shell/ThemeToggle/ThemeToggle";
import { useTransactionDialog } from "@/components/transactions/TransactionDialogProvider";
import { logoutAction } from "@/app/actions/auth";
import styles from "./Topbar.module.scss";

type TopbarProps = {
  accountLabel: string;
  avatarInitials: string;
};

export function Topbar({ accountLabel, avatarInitials }: TopbarProps) {
  const pathname = usePathname();
  const pageTitle = getPageTitle(pathname);
  const showTitle = pathname !== "/";
  const { openCreate } = useTransactionDialog();

  return (
    <header className={styles.topbar}>
      <div className={styles.start}>
        <MobileNavTrigger />
        {showTitle ? (
          <h1 className={styles.title}>{pageTitle}</h1>
        ) : (
          <span className={styles.titlePlaceholder} aria-hidden />
        )}
      </div>

      <div className={styles.end}>
        <MonthSelector />
        <Button
          variant="primary"
          size="sm"
          className={styles.newTx}
          onClick={() => openCreate()}
        >
          <Plus size={16} aria-hidden />
          תנועה חדשה
        </Button>
        <ThemeToggle />
        <div className={styles.profile} aria-label="פרופיל משתמש">
          <span className={styles.avatar} aria-hidden>
            {avatarInitials}
          </span>
          <span className={styles.profileName}>{accountLabel}</span>
        </div>
        <form action={logoutAction}>
          <Button variant="ghost" size="sm" type="submit">
            יציאה
          </Button>
        </form>
      </div>
    </header>
  );
}