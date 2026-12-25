"use client";

import { useEffect, useRef, useState } from "react";
import { TransactionKindPill } from "@/components/dashboard/TransactionKindPill";
import { useReportingMonth } from "@/components/providers/ReportingMonthProvider";
import { Button } from "@/components/ui/Button/Button";
import { Dialog } from "@/components/ui/Dialog/Dialog";
import { TRANSACTION_KIND_COLORS, type TransactionKind } from "@/lib/domain/transaction-types";
import { formatSignedAgorot } from "@/lib/finance/aggregations";
import { formatAgorot } from "@/lib/reports/report-format";
import { formatReportRangeHe, type DateRange } from "@/lib/reports/report-period";
import type { ReportTransactionsPage } from "@/lib/reports/report-transactions";
import styles from "./ReportTransactionsDialog.module.scss";

type Props = {
  categoryId: string;
  kind: TransactionKind;
  range: DateRange;
  onClose: () => void;
};

export function ReportTransactionsDialog({ categoryId, kind, range, onClose }: Props) {
  const { monthKey } = useReportingMonth();
  const query = new URLSearchParams({
    month: monthKey,
    categoryId,
    kind,
    from: range.startISO,
    to: range.endISO,
  }).toString();

  return <Transactions key={query} query={query} range={range} onClose={onClose} />;
}

function Transactions({ query, range, onClose }: Pick<Props, "range" | "onClose"> & { query: string }) {
  const content = useRef<HTMLDivElement>(null);
  const [cursors, setCursors] = useState<string[]>([]);
  const [page, setPage] = useState<ReportTransactionsPage | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const panel = content.current?.closest<HTMLElement>('[role="dialog"]');
    if (!panel) return;
    const trigger = document.activeElement;
    content.current?.focus();
    const trapTab = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const targets = panel.querySelectorAll<HTMLElement>('button:enabled, [tabindex="0"]');
      const first = targets[0];
      const last = targets[targets.length - 1];
      if (document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    panel.addEventListener("keydown", trapTab);
    return () => {
      panel.removeEventListener("keydown", trapTab);
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams(query);
    const cursor = cursors.at(-1);
    if (cursor) params.set("cursor", cursor);

    async function load() {
      try {
        const response = await fetch(`/api/reports/transactions?${params}`, {
          cache: "no-store",
          redirect: "error",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const data: ReportTransactionsPage = await response.json();
        if (!controller.signal.aborted) setPage(data);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [query, cursors]);

  function goTo(history: string[]) {
    content.current?.focus();
    setPage(null);
    setFailed(false);
    setCursors(history);
  }

  const next = page?.nextCursor;
  const footer = page && (next || cursors.length > 0) ? (
    <div className={styles.pagination} dir="rtl">
      <Button variant="secondary" size="sm" disabled={!cursors.length} onClick={() => goTo(cursors.slice(0, -1))}>
        הקודם
      </Button>
      <span>עמוד {cursors.length + 1}</span>
      <Button variant="secondary" size="sm" disabled={!next} onClick={() => next && goTo([...cursors, next])}>
        הבא
      </Button>
    </div>
  ) : null;

  return (
    <Dialog open title="פירוט תנועות לפי קטגוריה" onClose={onClose} footer={footer}>
      <div
        ref={content}
        className={styles.content}
        dir="rtl"
        role="region"
        aria-label="תנועות בטווח הנבחר"
        tabIndex={0}
      >
        <div className={styles.range}>{formatReportRangeHe(range)}</div>
        {failed ? (
          <div className={styles.message} role="alert">
            לא ניתן לטעון את התנועות.
            <Button variant="secondary" size="sm" onClick={() => goTo([...cursors])}>
              ניסיון נוסף
            </Button>
          </div>
        ) : !page ? (
          <div className={styles.message} role="status">טוען תנועות…</div>
        ) : (
          <>
            <div className={styles.summary} role="status">
              <strong><bdi>{page.categoryNameHe}</bdi></strong>
              <span>מספר תנועות: {page.count.toLocaleString("he-IL")}</span>
              <span>סה״כ: <bdi dir="ltr">{formatAgorot(page.totalAgorot)}</bdi></span>
            </div>
            {page.rows.length === 0 ? (
              <div className={styles.message}>אין תנועות להצגה בטווח שנבחר.</div>
            ) : (
              <ul className={styles.list}>
                {page.rows.map((row) => (
                  <li key={row.id} className={styles.row}>
                    <bdi>{row.description}</bdi>
                    <bdi dir="ltr" style={{ color: TRANSACTION_KIND_COLORS[row.kind] }}>
                      {formatSignedAgorot(row.amountAgorot, row.kind)}
                    </bdi>
                    <div className={styles.meta}>
                      <time dateTime={row.effectiveDateISO} dir="ltr">
                        {row.effectiveDateISO.split("-").reverse().join(".")}
                      </time>
                      <TransactionKindPill kind={row.kind} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
