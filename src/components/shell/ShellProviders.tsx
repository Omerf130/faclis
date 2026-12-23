"use client";

import type { ReactNode } from "react";
import { ReportingMonthProvider } from "@/components/providers/ReportingMonthProvider";
import { MobileNavProvider } from "@/components/shell/MobileNav/MobileNavProvider";
import { AppShell } from "@/components/shell/AppShell/AppShell";
import { TransactionDialogProvider } from "@/components/transactions/TransactionDialogProvider";

type ShellProvidersProps = {
  serverMonthKey: string;
  accountLabel: string;
  avatarInitials: string;
  children: ReactNode;
};

export function ShellProviders({
  serverMonthKey,
  accountLabel,
  avatarInitials,
  children,
}: ShellProvidersProps) {
  return (
    <ReportingMonthProvider serverMonthKey={serverMonthKey}>
      <TransactionDialogProvider>
        <MobileNavProvider>
          <AppShell accountLabel={accountLabel} avatarInitials={avatarInitials}>
            {children}
          </AppShell>
        </MobileNavProvider>
      </TransactionDialogProvider>
    </ReportingMonthProvider>
  );
}