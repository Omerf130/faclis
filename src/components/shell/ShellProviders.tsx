"use client";

import type { ReactNode } from "react";
import { ReportingMonthProvider } from "@/components/providers/ReportingMonthProvider";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { MobileNavProvider } from "@/components/shell/MobileNav/MobileNavProvider";
import { AppShell } from "@/components/shell/AppShell/AppShell";
import { TransactionDialogProvider } from "@/components/transactions/TransactionDialogProvider";
import type { ThemePreference } from "@/lib/user/theme";

type ShellProvidersProps = {
  serverMonthKey: string;
  accountLabel: string;
  avatarInitials: string;
  themePreference: ThemePreference;
  children: ReactNode;
};

export function ShellProviders({
  serverMonthKey,
  accountLabel,
  avatarInitials,
  themePreference,
  children,
}: ShellProvidersProps) {
  return (
    <ThemeProvider initialTheme={themePreference}>
      <ReportingMonthProvider serverMonthKey={serverMonthKey}>
        <TransactionDialogProvider>
          <MobileNavProvider>
            <AppShell accountLabel={accountLabel} avatarInitials={avatarInitials}>
              {children}
            </AppShell>
          </MobileNavProvider>
        </TransactionDialogProvider>
      </ReportingMonthProvider>
    </ThemeProvider>
  );
}