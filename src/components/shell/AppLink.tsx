"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { useReportingMonth } from "@/components/providers/ReportingMonthProvider";
import { appendReportingMonthToHref } from "@/lib/dates/reporting-month";

type AppLinkProps = ComponentProps<typeof Link>;

export function AppLink({ href, ...rest }: AppLinkProps) {
  const { monthKey } = useReportingMonth();

  const resolvedHref =
    typeof href === "string"
      ? appendReportingMonthToHref(href, monthKey)
      : href;

  return <Link href={resolvedHref} {...rest} />;
}