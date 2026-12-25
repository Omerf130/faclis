import { cookies, headers } from "next/headers";
import { ShellProviders } from "@/components/shell/ShellProviders";
import { requireCurrentUser } from "@/lib/auth/current-user";
import {
  avatarInitials,
  displayFullName,
} from "@/lib/user/profile";
import {
  parseReportingMonthKey,
  resolveReportingMonthKey,
} from "@/lib/dates/reporting-month";

const REPORTING_MONTH_COOKIE = "reporting-month";

export async function ShellWithReportingMonth({
  children,
}: {
  children: React.ReactNode;
}) {
  const headerList = await headers();
  const fromHeader = headerList.get("x-reporting-month");
  const cookieStore = await cookies();
  const fromCookie = cookieStore.get(REPORTING_MONTH_COOKIE)?.value;

  const serverMonthKey =
    (fromHeader && parseReportingMonthKey(fromHeader) && fromHeader) ||
    (fromCookie && parseReportingMonthKey(fromCookie) && fromCookie) ||
    resolveReportingMonthKey(null, new Date());

  const user = await requireCurrentUser();
  const accountLabel = displayFullName(user);
  const initials = avatarInitials(user);

  return (
    <ShellProviders
      serverMonthKey={serverMonthKey}
      accountLabel={accountLabel}
      avatarInitials={initials}
      themePreference={user.themePreference}
    >
      {children}
    </ShellProviders>
  );
}