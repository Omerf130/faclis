import { Suspense } from "react";
import { ShellWithReportingMonth } from "@/components/shell/ShellWithReportingMonth";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense
      fallback={
        <main className="shell-suspense-fallback" aria-busy="true" aria-live="polite" />
      }
    >
      <ShellWithReportingMonth>{children}</ShellWithReportingMonth>
    </Suspense>
  );
}