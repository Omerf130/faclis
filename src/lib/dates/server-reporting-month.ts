import { cookies, headers } from "next/headers";
import {
  parseReportingMonthKey,
  resolveReportingMonthKey,
} from "@/lib/dates/reporting-month";

const REPORTING_MONTH_COOKIE = "reporting-month";

export async function getServerReportingMonthKey(): Promise<string> {
  const headerList = await headers();
  const fromHeader = headerList.get("x-reporting-month");
  const cookieStore = await cookies();
  const fromCookie = cookieStore.get(REPORTING_MONTH_COOKIE)?.value;

  if (fromHeader && parseReportingMonthKey(fromHeader)) return fromHeader;
  if (fromCookie && parseReportingMonthKey(fromCookie)) return fromCookie;
  return resolveReportingMonthKey(null, new Date());
}