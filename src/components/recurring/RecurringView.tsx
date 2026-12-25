"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarDays,
  PiggyBank,
  Plus,
  Repeat,
  ShoppingCart,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { formatIlsFromAgorot } from "@/lib/domain/money";
import { formatSignedAgorot } from "@/lib/finance/aggregations";
import {
  TRANSACTION_KIND_COLORS,
  TRANSACTION_KIND_LABELS,
  type TransactionKind,
} from "@/lib/domain/transaction-types";
import { formatScheduledDateHe } from "@/lib/finance/recurring-core";
import type {
  PendingOccurrenceRow,
  RecurringConfigRow,
  RecurringSnapshot,
} from "@/lib/finance/recurring-service";
import {
  cancelRecurringAction,
  pauseRecurringAction,
  resumeRecurringAction,
  skipNextRecurringAction,
  skipOccurrenceAction,
} from "@/app/actions/recurring";
import { CategoryIcon, hasSpecificCategoryIcon } from "@/lib/icons/category-icons";
import { PageHeading } from "@/components/ui/PageHeading/PageHeading";
import { FinancialMetricCard } from "@/components/ui/FinancialMetricCard/FinancialMetricCard";
import { Button } from "@/components/ui/Button/Button";
import { Card } from "@/components/ui/Card/Card";
import { Dialog } from "@/components/ui/Dialog/Dialog";
import { OverflowMenu, type OverflowMenuItem } from "@/components/monthly-budget/OverflowMenu";
import { RecurringFormDialog } from "./RecurringFormDialog";
import { ApproveOccurrenceDialog } from "./ApproveOccurrenceDialog";
import styles from "./RecurringView.module.scss";

type RecurringActionResult = { ok: true } | { ok: false; errorHe: string };

const EXPECTED_METRICS: { kind: TransactionKind; label: string; icon: ReactNode }[] = [
  { kind: "income", label: "הכנסות צפויות", icon: <Wallet size={16} /> },
  { kind: "expense", label: "הוצאות צפויות", icon: <ShoppingCart size={16} /> },
  { kind: "savings", label: "חסכונות צפויים", icon: <PiggyBank size={16} /> },
  { kind: "investment", label: "השקעות צפויות", icon: <TrendingUp size={16} /> },
];

type FormState = null | { mode: "create" } | { mode: "edit"; row: RecurringConfigRow };

export function RecurringView({ snapshot }: { snapshot: RecurringSnapshot }) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(null);
  const [approving, setApproving] = useState<PendingOccurrenceRow | null>(null);
  const [cancelling, setCancelling] = useState<RecurringConfigRow | null>(null);

  const run = (action: () => Promise<RecurringActionResult>, after?: () => void) => {
    setError(null);
    startTransition(async () => {
      const res = await action();
      if (!res.ok) {
        setError(res.errorHe);
        return;
      }
      after?.();
      router.refresh();
    });
  };

  const onSaved = () => {
    setForm(null);
    setApproving(null);
    router.refresh();
  };

  return (
    <div className={styles.page}>
      <PageHeading
        title="תנועות קבועות"
        description="ניהול ההכנסות וההוצאות החוזרות שלך"
        actions={
          <Button variant="primary" size="sm" onClick={() => setForm({ mode: "create" })}>
            <Plus size={16} aria-hidden />
            תנועה קבועה חדשה
          </Button>
        }
      />

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      <section aria-labelledby="recurring-expected-title" className={styles.section}>
        <div className={styles.sectionHead}>
          <h2 id="recurring-expected-title" className={styles.sectionTitle}>
            סכומים צפויים ב{snapshot.monthLabelHe}
          </h2>
          <p className={styles.sectionNote}>
            לפי לוח התזמון של התנועות הקבועות — אינם חלק מהסיכומים בפועל עד
            לרישום התנועה.
          </p>
        </div>
        <div className={styles.metrics}>
          {EXPECTED_METRICS.map((m) => (
            <FinancialMetricCard
              key={m.kind}
              kind={m.kind}
              compact
              label={m.label}
              icon={m.icon}
              amountDisplay={formatIlsFromAgorot(snapshot.expected[m.kind])}
            />
          ))}
        </div>
      </section>

      {snapshot.pending.length > 0 ? (
        <section aria-labelledby="recurring-pending-title" className={styles.section}>
          <div className={styles.sectionHead}>
            <h2 id="recurring-pending-title" className={styles.sectionTitle}>
              תנועות שממתינות לאישור
            </h2>
            <p className={styles.sectionNote}>
              מופעים אלה אינם נכללים בסיכומים ובתקציבים עד לאישורם.
            </p>
          </div>
          <ul className={styles.pendingList}>
            {snapshot.pending.map((p) => (
              <li key={p.id} className={styles.pendingRow}>
                <span
                  className={styles.kindDot}
                  style={{ background: TRANSACTION_KIND_COLORS[p.kind] }}
                  aria-hidden
                />
                <div className={styles.pendingMain}>
                  <span className={styles.rowTitle}>{p.description}</span>
                  <span className={styles.rowMeta}>
                    {p.categoryNameHe} · {TRANSACTION_KIND_LABELS[p.kind]} ·{" "}
                    {formatScheduledDateHe(p.scheduledDateISO)}
                  </span>
                  {!p.categoryAvailable ? (
                    <span className={styles.warning}>
                      <AlertTriangle size={13} aria-hidden />
                      הקטגוריה אינה זמינה — יש לבחור קטגוריה פעילה באישור
                    </span>
                  ) : null}
                </div>
                <span
                  className={styles.amount}
                  style={{ color: TRANSACTION_KIND_COLORS[p.kind] }}
                >
                  {formatSignedAgorot(p.amountAgorot, p.kind)}
                </span>
                <div className={styles.pendingActions}>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={busy}
                    onClick={() => setApproving(p)}
                  >
                    בדיקה ואישור
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => run(() => skipOccurrenceAction(p.id))}
                  >
                    דילוג
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="recurring-list-title" className={styles.section}>
        <div className={styles.sectionHead}>
          <h2 id="recurring-list-title" className={styles.sectionTitle}>
            התנועות הקבועות שלך
          </h2>
          {snapshot.configs.length > 0 ? (
            <p className={styles.sectionNote}>
              השהיה עוצרת יצירת מופעים חדשים; חידוש ממשיך מהיום ואינו משלים את
              תקופת ההשהיה.
            </p>
          ) : null}
        </div>

        {snapshot.configs.length === 0 ? (
          <Card padding="md" className={styles.emptyCard}>
            <span className={styles.emptyIcon} aria-hidden>
              <Repeat size={20} />
            </span>
            <div className={styles.emptyBody}>
              <h3 className={styles.emptyTitle}>אין עדיין תנועות קבועות</h3>
              <p className={styles.emptyDesc}>
                הגדירו משכורת, שכירות, מנויים או הפקדות קבועות — והן יירשמו לפי
                לוח הזמנים שתבחרו.
              </p>
              <Button variant="primary" size="sm" onClick={() => setForm({ mode: "create" })}>
                תנועה קבועה חדשה
              </Button>
            </div>
          </Card>
        ) : (
          <ul className={styles.configGrid}>
            {snapshot.configs.map((c) => (
              <ConfigCard
                key={c.id}
                row={c}
                busy={busy}
                onEdit={() => setForm({ mode: "edit", row: c })}
                onPause={() => run(() => pauseRecurringAction(c.id))}
                onResume={() => run(() => resumeRecurringAction(c.id))}
                onSkipNext={(date) => run(() => skipNextRecurringAction(c.id, date))}
                onCancel={() => setCancelling(c)}
              />
            ))}
          </ul>
        )}
      </section>

      <RecurringFormDialog
        open={form !== null}
        initial={form?.mode === "edit" ? form.row : null}
        todayISO={snapshot.todayISO}
        onClose={() => setForm(null)}
        onSaved={onSaved}
      />

      <ApproveOccurrenceDialog
        occurrence={approving}
        onClose={() => setApproving(null)}
        onApproved={onSaved}
      />

      <Dialog
        open={cancelling !== null}
        onClose={() => setCancelling(null)}
        title="ביטול תנועה קבועה"
        footer={
          <div className={styles.dialogFooter}>
            <Button variant="ghost" onClick={() => setCancelling(null)} disabled={busy}>
              חזרה
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => {
                const target = cancelling;
                if (!target) return;
                run(() => cancelRecurringAction(target.id), () => setCancelling(null));
              }}
            >
              ביטול התנועה הקבועה
            </Button>
          </div>
        }
      >
        <p className={styles.dialogText}>
          לא ייווצרו עוד מופעים של <strong>{cancelling?.description}</strong>.
          תנועות שכבר נרשמו יישארו בהיסטוריה, ומופעים שממתינים לאישור יישארו
          זמינים לטיפול.
        </p>
      </Dialog>
    </div>
  );
}

const KIND_ICONS: Record<TransactionKind, typeof Wallet> = {
  income: Wallet,
  expense: ShoppingCart,
  savings: PiggyBank,
  investment: TrendingUp,
};

function KindIcon({ kind }: { kind: TransactionKind }) {
  const Icon = KIND_ICONS[kind];
  return <Icon size={18} aria-hidden />;
}

function ConfigCard({
  row,
  busy,
  onEdit,
  onPause,
  onResume,
  onSkipNext,
  onCancel,
}: {
  row: RecurringConfigRow;
  busy: boolean;
  onEdit: () => void;
  onPause: () => void;
  onResume: () => void;
  onSkipNext: (dateISO: string) => void;
  onCancel: () => void;
}) {
  const next = row.nextOccurrenceDateISO;
  const items: OverflowMenuItem[] = [
    { label: "עריכת מופעים עתידיים", onSelect: onEdit },
    row.status === "active"
      ? { label: "השהיה", onSelect: onPause }
      : { label: "חידוש", onSelect: onResume },
    ...(row.status === "active" && next
      ? [{ label: "דילוג על המופע הבא", onSelect: () => onSkipNext(next) }]
      : []),
    { label: "ביטול התנועה הקבועה", onSelect: onCancel, tone: "danger" as const },
  ];

  return (
    <li className={styles.configCard}>
      <div className={styles.cardHead}>
        <span className={styles.cardTitle}>
          <span
            className={styles.cardIcon}
            style={{ color: TRANSACTION_KIND_COLORS[row.kind] }}
          >
            {hasSpecificCategoryIcon(row.categoryIconKey) ? (
              <CategoryIcon iconKey={row.categoryIconKey} size={18} />
            ) : (
              <KindIcon kind={row.kind} />
            )}
          </span>
          <span className={styles.cardTitleText}>
            <span className={styles.rowTitle}>{row.description}</span>
            <span className={styles.rowMeta}>
              {row.categoryNameHe} · {TRANSACTION_KIND_LABELS[row.kind]}
            </span>
          </span>
        </span>
        <OverflowMenu
          label={`פעולות עבור ${row.description}`}
          items={items}
          disabled={busy}
        />
      </div>

      <p className={styles.cardAmount} style={{ color: TRANSACTION_KIND_COLORS[row.kind] }}>
        {formatSignedAgorot(row.amountAgorot, row.kind)}
      </p>

      <ul className={styles.cardFacts}>
        <li>
          <Repeat size={14} aria-hidden />
          <span className="sr-only">תזמון: </span>
          {row.scheduleLabelHe}
        </li>
        <li>
          <CalendarDays size={14} aria-hidden />
          {next ? (
            <>
              המופע הבא: <strong>{formatScheduledDateHe(next)}</strong>
            </>
          ) : (
            "מושהית — לא ייווצרו מופעים"
          )}
        </li>
      </ul>

      <div className={styles.chips}>
        <span
          className={[
            styles.chip,
            row.status === "active" ? styles.chipActive : styles.chipPaused,
          ].join(" ")}
        >
          {row.status === "active" ? "פעילה" : "מושהית"}
        </span>
        <span className={styles.chip}>
          {row.registrationMode === "automatic" ? "רישום אוטומטי" : "דורש אישור"}
        </span>
        {row.weeklyBudgetEnabled ? (
          <span className={styles.chip}>בתקציב השבועי</span>
        ) : null}
        {!row.categoryAvailable ? (
          <span className={[styles.chip, styles.chipWarning].join(" ")}>
            קטגוריה לא זמינה
          </span>
        ) : null}
      </div>
    </li>
  );
}