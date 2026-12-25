"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { REPORT_TABS, type ReportTab } from "@/lib/reports/report-period";
import styles from "./ReportsView.module.scss";

export function ReportsTabs({ active }: { active: ReportTab }) {
  const search = useSearchParams();
  const pathname = usePathname();
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = list.current;
    const current = container?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (container && current && container.scrollWidth > container.clientWidth) {
      const box = container.getBoundingClientRect();
      const tab = current.getBoundingClientRect();
      if (tab.left < box.left) container.scrollLeft += tab.left - box.left;
      if (tab.right > box.right) container.scrollLeft += tab.right - box.right;
    }
  }, [active]);

  return (
    <div ref={list} className={styles.tabs} role="tablist" aria-label="סוגי דוחות">
      {REPORT_TABS.map(({ id, label }, index) => {
        const params = new URLSearchParams(search.toString());
        params.set("tab", id);
        return (
          <Link
            key={id}
            href={`${pathname}?${params}`}
            scroll={false}
            prefetch={false}
            id={`report-tab-${id}`}
            role="tab"
            aria-selected={active === id}
            aria-controls="report-panel"
            tabIndex={active === id ? 0 : -1}
            className={styles.tab}
            onKeyDown={(event) => {
              const n = REPORT_TABS.length;
              let next: number;
              switch (event.key) {
                case "ArrowLeft": next = (index + 1) % n; break; // RTL
                case "ArrowRight": next = (index + n - 1) % n; break;
                case "Home": next = 0; break;
                case "End": next = n - 1; break;
                case " ":
                  event.preventDefault();
                  event.currentTarget.click();
                  return;
                default: return;
              }
              event.preventDefault();
              list.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
            }}
          >
            {label}
          </Link>
        );
      })}
    </div>
  );
}