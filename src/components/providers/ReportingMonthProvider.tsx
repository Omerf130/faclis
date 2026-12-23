"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  parseReportingMonthKey,
  reportingMonthToKey,
  shiftReportingMonth,
  type ReportingMonth,
  REPORTING_MONTH_PARAM,
} from "@/lib/dates/reporting-month";

type ReportingMonthContextValue = {
  month: ReportingMonth;
  monthKey: string;
  setMonth: (month: ReportingMonth) => void;
  goToPreviousMonth: () => void;
  goToNextMonth: () => void;
};

const ReportingMonthContext = createContext<ReportingMonthContextValue | null>(
  null,
);

function monthFromKey(monthKey: string): ReportingMonth {
  const parsed = parseReportingMonthKey(monthKey);
  if (!parsed) {
    throw new Error(`Invalid reporting month key: ${monthKey}`);
  }
  return parsed;
}

type ReportingMonthProviderProps = {
  serverMonthKey: string;
  children: ReactNode;
};

export function ReportingMonthProvider({
  serverMonthKey,
  children,
}: ReportingMonthProviderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const paramRaw = searchParams.get(REPORTING_MONTH_PARAM);

  const monthKey = useMemo(() => {
    if (paramRaw && parseReportingMonthKey(paramRaw)) {
      return paramRaw;
    }
    if (parseReportingMonthKey(serverMonthKey)) {
      return serverMonthKey;
    }
    return serverMonthKey;
  }, [paramRaw, serverMonthKey]);

  const month = useMemo(() => monthFromKey(monthKey), [monthKey]);

  const setMonth = useCallback(
    (next: ReportingMonth) => {
      const nextKey = reportingMonthToKey(next);
      const params = new URLSearchParams(searchParams.toString());
      params.set(REPORTING_MONTH_PARAM, nextKey);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const goToPreviousMonth = useCallback(() => {
    setMonth(shiftReportingMonth(month, -1));
  }, [month, setMonth]);

  const goToNextMonth = useCallback(() => {
    setMonth(shiftReportingMonth(month, 1));
  }, [month, setMonth]);

  const value = useMemo(
    () => ({
      month,
      monthKey,
      setMonth,
      goToPreviousMonth,
      goToNextMonth,
    }),
    [month, monthKey, setMonth, goToPreviousMonth, goToNextMonth],
  );

  return (
    <ReportingMonthContext.Provider value={value}>
      {children}
    </ReportingMonthContext.Provider>
  );
}

const noopMonthAction = () => undefined;

/** Prerender / Suspense fallback — no useSearchParams, matches serverMonthKey. */
export function ReportingMonthStaticShell({
  serverMonthKey,
  children,
}: ReportingMonthProviderProps) {
  const month = useMemo(() => monthFromKey(serverMonthKey), [serverMonthKey]);
  const value = useMemo(
    () => ({
      month,
      monthKey: serverMonthKey,
      setMonth: noopMonthAction,
      goToPreviousMonth: noopMonthAction,
      goToNextMonth: noopMonthAction,
    }),
    [month, serverMonthKey],
  );

  return (
    <ReportingMonthContext.Provider value={value}>
      {children}
    </ReportingMonthContext.Provider>
  );
}

export function useReportingMonth(): ReportingMonthContextValue {
  const ctx = useContext(ReportingMonthContext);
  if (!ctx) {
    throw new Error("useReportingMonth must be used within ReportingMonthProvider");
  }
  return ctx;
}