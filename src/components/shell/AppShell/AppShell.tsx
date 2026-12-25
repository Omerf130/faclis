import type { ReactNode } from "react";
import { PwaUpdateBanner } from "@/components/pwa/PwaUpdateBanner";
import { Sidebar } from "@/components/shell/Sidebar/Sidebar";
import { Topbar } from "@/components/shell/Topbar/Topbar";
import styles from "./AppShell.module.scss";

type AppShellProps = {
  children: ReactNode;
  accountLabel: string;
  avatarInitials: string;
};

export function AppShell({
  children,
  accountLabel,
  avatarInitials,
}: AppShellProps) {
  return (
    <div className={styles.shell}>
      <Sidebar />
      <div className={styles.mainColumn}>
        <Topbar accountLabel={accountLabel} avatarInitials={avatarInitials} />
        <main className={styles.main} id="main-content">
          {children}
        </main>
        <PwaUpdateBanner />
      </div>
    </div>
  );
}