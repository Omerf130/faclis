"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Wallet } from "lucide-react";
import {
  formatIsraelWeekRangeNavHe,
  shiftWeekSunday,
  weekSundayContaining,
} from "@/lib/dates/israel-week";
import { formatIlsFromAgorot, type Agorot } from "@/lib/domain/money";
import { TRANSACTION_KIND_COLORS } from "@/lib/domain/transaction-types";
import type { WeeklyBudgetSnapshot } from "@/lib/finance/weekly-budget-service";
import type { MonthlyBudgetSnapshot } from "@/lib/finance/monthly-budget-service";
import { MonthlyBudgetTab } from "@/components/monthly-budget/MonthlyBudgetTab";
import {
  resetWeekOverrideAction,
  setDefaultWeeklyBudgetAction,
  setWeekOverrideBudgetAction,
} from "@/app/actions/weekly-budget";
import { useTransactionDialog } from "@/components/transactions/TransactionDialogProvider";
import { Button } from "@/components/ui/Button/Button";
import { Card } from "@/components/ui/Card/Card";
import { Dialog } from "@/components/ui/Dialog/Dialog";
import { IconButton } from "@/components/ui/IconButton/IconButton";
import { Input } from "@/components/ui/Input/Input";
import { TransactionKindPill } from "@/components/dashboard/TransactionKindPill";
import dashStyles from "@/components/dashboard/DashboardView.module.scss";
import styles from "./WeeklyBudgetPageView.module.scss";

const TEMPORAL_LABEL = {
  current: "שבוע נוכחי",
  past: "שבוע היסטורי",
  future: "שבוע עתידי",
} as const;

type TabId = "weekly" | "monthly";

type Props = {
  snapshot: WeeklyBudgetSnapshot;
  monthlySnapshot: MonthlyBudgetSnapshot;
  weekOptions: { value: string; label: string }[];
  todayISO: string;
  initialTab?: TabId;
};

export function WeeklyBudgetPageView({
  snapshot,
  monthlySnapshot,
  weekOptions,
  todayISO,
  initialTab = "weekly",
}: Props) {
  const router = useRouter();
  const { openCreate } = useTransactionDialog();
  const [tab, setTab] = useState<TabId>(initialTab);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [editWeekOpen, setEditWeekOpen] = useState(false);
  const [editDefaultOpen, setEditDefaultOpen] = useState(false);
  const [weekAmount, setWeekAmount] = useState("");
  const [defaultAmount, setDefaultAmount] = useState("");

  const { metrics } = snapshot;
  const currentSunday = weekSundayContaining(todayISO);
  const weekNavLabel = formatIsraelWeekRangeNavHe(snapshot.weekSundayISO);
  const progressClass = useMemo(() => {
    if (!metrics.configured) return "";
    const map = {
      normal: "progress_normal",
      warning: "progress_warning",
      utilized: "progress_utilized",
      exceeded: "progress_exceeded",
      none: "",
    } as const;
    return dashStyles[map[metrics.visualState]] ?? "";
  }, [metrics]);

  const utilizationWidth =
    metrics.utilizationPercent === null
      ? 0
      : Math.min(100, Math.max(0, metrics.utilizationPercent));

  const goWeek = (weekSundayISO: string) => {
    router.push(`/budgets?week=${weekSundayISO}`);
  };

  const openWeekDialog = (mode: "week" | "default") => {
    if (mode === "week") {
      setWeekAmount(
        metrics.configured ? String(metrics.budgetAgorot / 100) : "",
      );
      setEditWeekOpen(true);
    } else {
      setDefaultAmount("");
      setEditDefaultOpen(true);
    }
  };

  const submitWeekOverride = () => {
    setError(null);
    const fd = new FormData();
    fd.set("weekSundayISO", snapshot.weekSundayISO);
    fd.set("amount", weekAmount);
    startTransition(async () => {
      const res = await setWeekOverrideBudgetAction(fd);
      if (!res.ok) {
        setError(res.errorHe);
        return;
      }
      setEditWeekOpen(false);
      router.refresh();
    });
  };

  const submitDefault = () => {
    setError(null);
    const fd = new FormData();
    fd.set("amount", defaultAmount);
    fd.set("effectiveFromWeekSunday", snapshot.weekSundayISO);
    startTransition(async () => {
      const res = await setDefaultWeeklyBudgetAction(fd);
      if (!res.ok) {
        setError(res.errorHe);
        return;
      }
      setEditDefaultOpen(false);
      router.refresh();
    });
  };

  const resetOverride = () => {
    setError(null);
    startTransition(async () => {
      const res = await resetWeekOverrideAction(snapshot.weekSundayISO);
      if (!res.ok) setError(res.errorHe);
      else router.refresh();
    });
  };

  const allocateRemainder = (kind: "savings" | "investment") => {
    if (metrics.remainingAgorot <= 0) return;
    openCreate({
      defaultKind: kind,
      allocateFromWeek: {
        weekSundayISO: snapshot.weekSundayISO,
        maxAgorot: metrics.remainingAgorot,
      },
      effectiveDateISO: todayISO,
    });
  };

  const isNegative = metrics.remainingAgorot < 0;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>תקציבים</h1>
        <p className={styles.subtitle}>ניהול ומעקב אחר התקציבים שלך</p>
      </header>

      <div className={styles.tabs} role="tablist" aria-label="סוג תקציב">
        <button
          type="button"
          role="tab"
          className={styles.tab}
          aria-selected={tab === "weekly"}
          onClick={() => setTab("weekly")}
        >
          תקציב שבועי
        </button>
        <button
          type="button"
          role="tab"
          className={styles.tab}
          aria-selected={tab === "monthly"}
          onClick={() => setTab("monthly")}
        >
          תקציב חודשי
        </button>
      </div>

      {tab === "weekly" ? (
        <div
          className={styles.tabPanel}
          role="tabpanel"
          aria-label="תקציב שבועי"
        >
          <Card padding="md" className={styles.panel}>
            <WeekNav
              weekSundayISO={snapshot.weekSundayISO}
              weekNavLabel={weekNavLabel}
              currentSunday={currentSunday}
              weekOptions={weekOptions}
              disabled={pending}
              onSelectWeek={goWeek}
            />

            {!metrics.configured ? (
              <UnconfiguredBudgetState
                assignedConsumption={snapshot.assignedConsumptionAgorot}
                onDefault={() => openWeekDialog("default")}
                onWeek={() => openWeekDialog("week")}
              />
            ) : (
              <ConfiguredBudgetMetrics
                metrics={metrics}
                isNegative={isNegative}
                progressClass={progressClass}
                utilizationWidth={utilizationWidth}
                onAllocateSavings={() => allocateRemainder("savings")}
                onAllocateInvestment={() => allocateRemainder("investment")}
                pending={pending}
              />
            )}

            {metrics.configured ? (
              <ConfigToolbar
                pending={pending}
                hasOverride={snapshot.hasOverride}
                onEditWeek={() => openWeekDialog("week")}
                onEditDefault={() => openWeekDialog("default")}
                onResetOverride={resetOverride}
              />
            ) : null}

            {error ? (
              <p className={styles.error} role="alert">
                {error}
              </p>
            ) : null}
          </Card>

          <AssignedTransactionsList transactions={snapshot.transactions} />
        </div>
      ) : (
        <div
          className={styles.tabPanel}
          role="tabpanel"
          aria-label="תקציב חודשי"
        >
          <MonthlyBudgetTab snapshot={monthlySnapshot} />
        </div>
      )}

      <BudgetConfigDialog
        open={editWeekOpen}
        title="תקציב מותאם אישית לשבוע"
        rangeLabel={weekNavLabel}
        amount={weekAmount}
        onAmountChange={setWeekAmount}
        hint="תקציב זה חל רק על השבוע הנבחר. ניתן להגדיר גם 0 ₪ במפורש."
        placeholder="1500"
        onClose={() => setEditWeekOpen(false)}
        onSubmit={submitWeekOverride}
        pending={pending}
      />

      <BudgetConfigDialog
        open={editDefaultOpen}
        title="תקציב קבוע שבועי"
        rangeLabel={weekNavLabel}
        amount={defaultAmount}
        onAmountChange={setDefaultAmount}
        hint={`יחול מהשבוע ${weekNavLabel} ואילך לכל השבועות שאין להם תקציב מותאם אישית.`}
        placeholder="1500"
        onClose={() => setEditDefaultOpen(false)}
        onSubmit={submitDefault}
        pending={pending}
      />
    </div>
  );
}

function ConfigToolbar(props: {
  pending: boolean;
  hasOverride: boolean;
  onEditWeek: () => void;
  onEditDefault: () => void;
  onResetOverride: () => void;
}) {
  return (
    <div className={styles.toolbar}>
      <Button
        variant="secondary"
        size="sm"
        disabled={props.pending}
        onClick={props.onEditWeek}
      >
        עריכת תקציב השבוע
      </Button>
      <Button
        variant="ghost"
        size="sm"
        disabled={props.pending}
        onClick={props.onEditDefault}
      >
        תקציב קבוע
      </Button>
      {props.hasOverride ? (
        <Button
          variant="ghost"
          size="sm"
          disabled={props.pending}
          onClick={props.onResetOverride}
        >
          איפוס לתקציב הקבוע
        </Button>
      ) : null}
    </div>
  );
}

function UnconfiguredBudgetState({
  assignedConsumption,
  onDefault,
  onWeek,
}: {
  assignedConsumption: Agorot;
  onDefault: () => void;
  onWeek: () => void;
}) {
  return (
    <div className={styles.compactEmpty}>
      <div className={styles.emptyIcon}>
        <Wallet size={20} aria-hidden />
      </div>
      <div className={styles.emptyCopy}>
        <h3>בוא נגדיר את התקציב השבועי שלך</h3>
        <p>הגדר סכום קבוע או תקציב מותאם לשבוע הנבחר.</p>
        <div className={styles.emptyActions}>
          <Button variant="primary" size="sm" onClick={onDefault}>
            הגדרת תקציב קבוע
          </Button>
          <Button variant="secondary" size="sm" onClick={onWeek}>
            הגדרה לשבוע זה בלבד
          </Button>
        </div>
        {assignedConsumption > 0 ? (
          <p className={styles.assignedWithoutBudget}>
            שויכו לשבוע זה תנועות בסך{" "}
            <strong>{formatIlsFromAgorot(assignedConsumption)}</strong> — ללא
            תקציב מוגדר.
          </p>
        ) : null}
      </div>
    </div>
  );
}

function ConfiguredBudgetMetrics({
  metrics,
  isNegative,
  progressClass,
  utilizationWidth,
  onAllocateSavings,
  onAllocateInvestment,
  pending,
}: {
  metrics: WeeklyBudgetSnapshot["metrics"];
  isNegative: boolean;
  progressClass: string;
  utilizationWidth: number;
  onAllocateSavings: () => void;
  onAllocateInvestment: () => void;
  pending: boolean;
}) {
  return (
    <>
      <section className={styles.hero}>
        <div>
          <span className={styles.label}>נותר לשבוע</span>
          <p
            className={[
              styles.heroAmount,
              isNegative ? dashStyles.negative : styles.positive,
            ].join(" ")}
          >
            {formatIlsFromAgorot(metrics.remainingAgorot)}
          </p>
        </div>
        <dl className={styles.stats}>
          <div>
            <dt>תקציב</dt>
            <dd>{formatIlsFromAgorot(metrics.budgetAgorot)}</dd>
          </div>
          <div>
            <dt>נוצל</dt>
            <dd>{formatIlsFromAgorot(metrics.consumedAgorot)}</dd>
          </div>
          <div>
            <dt>ניצול</dt>
            <dd>
              {metrics.utilizationPercent === null
                ? "—"
                : `${metrics.utilizationPercent}%`}
            </dd>
          </div>
        </dl>
      </section>

      <div
        className={[dashStyles.progressTrack, progressClass, styles.utilBar]
          .filter(Boolean)
          .join(" ")}
        aria-hidden
      >
        <div
          className={dashStyles.progressFill}
          style={{ width: `${utilizationWidth}%` }}
        />
      </div>

      <ul className={dashStyles.budgetList}>
        <BudgetRow
          label="הוצאות"
          color={TRANSACTION_KIND_COLORS.expense}
          amount={metrics.breakdown.expenseAgorot}
        />
        <BudgetRow
          label="חיסכון"
          color={TRANSACTION_KIND_COLORS.savings}
          amount={metrics.breakdown.savingsAgorot}
        />
        <BudgetRow
          label="השקעות"
          color={TRANSACTION_KIND_COLORS.investment}
          amount={metrics.breakdown.investmentAgorot}
        />
      </ul>

      {metrics.remainingAgorot > 0 ? (
        <div className={styles.allocateRow}>
          <span className={styles.label}>יתרה חיובית — הקצאה:</span>
          <Button
            variant="secondary"
            size="sm"
            disabled={pending}
            onClick={onAllocateSavings}
          >
            לחיסכון
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={pending}
            onClick={onAllocateInvestment}
          >
            להשקעה
          </Button>
        </div>
      ) : null}
    </>
  );
}

function AssignedTransactionsList({
  transactions,
}: {
  transactions: WeeklyBudgetSnapshot["transactions"];
}) {
  return (
    <Card padding="md" className={styles.panel}>
      <h3 className={styles.listTitle}>תנועות משויכות לשבוע</h3>
      {transactions.length === 0 ? (
        <p className={styles.emptyList}>אין תנועות משויכות לתקציב שבועי זה.</p>
      ) : (
        <>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>תאריך</th>
                <th>תיאור</th>
                <th>קטגוריה</th>
                <th>סוג</th>
                <th>סכום</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((tx) => (
                <tr key={tx.id}>
                  <td>{tx.effectiveDateISO}</td>
                  <td>{tx.description}</td>
                  <td>{tx.categoryNameHe}</td>
                  <td>
                    <TransactionKindPill kind={tx.kind} />
                  </td>
                  <td
                    style={{ color: TRANSACTION_KIND_COLORS[tx.kind] }}
                    className={styles.amount}
                  >
                    {formatIlsFromAgorot(tx.amountAgorot)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className={styles.txMobileList}>
            {transactions.map((tx) => (
              <li key={tx.id} className={styles.txMobileItem}>
                <div className={styles.txMobileMain}>
                  <span>{tx.description}</span>
                  <span
                    className={styles.amount}
                    style={{ color: TRANSACTION_KIND_COLORS[tx.kind] }}
                  >
                    {formatIlsFromAgorot(tx.amountAgorot)}
                  </span>
                </div>
                <div className={styles.txMobileMeta}>
                  <span>{tx.effectiveDateISO}</span>
                  <span>{tx.categoryNameHe}</span>
                  <TransactionKindPill kind={tx.kind} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function BudgetRow({
  label,
  color,
  amount,
}: {
  label: string;
  color: string;
  amount: Agorot;
}) {
  return (
    <li>
      <div className={dashStyles.budgetRowHead}>
        <span className={dashStyles.budgetRowTitle}>
          <span
            className={styles.dot}
            style={{ background: color }}
            aria-hidden
          />
          {label}
        </span>
        <span className={dashStyles.budgetRowMeta}>
          {formatIlsFromAgorot(amount)}
        </span>
      </div>
    </li>
  );
}

function WeekNav({
  weekSundayISO,
  weekNavLabel,
  currentSunday,
  weekOptions,
  disabled,
  onSelectWeek,
}: {
  weekSundayISO: string;
  weekNavLabel: string;
  currentSunday: string;
  weekOptions: { value: string; label: string }[];
  disabled: boolean;
  onSelectWeek: (w: string) => void;
}) {
  const selectRef = useRef<HTMLSelectElement>(null);

  return (
    <div className={styles.weekNav}>
      <IconButton
        label="שבוע קודם"
        size="sm"
        disabled={disabled}
        onClick={() => onSelectWeek(shiftWeekSunday(weekSundayISO, -1))}
      >
        <ChevronRight size={18} aria-hidden />
      </IconButton>

      <div className={styles.weekCenter}>
        <p className={styles.weekRangeLabel}>{weekNavLabel}</p>
        <button
          type="button"
          className={styles.weekPickerBtn}
          onClick={() => {
            const el = selectRef.current;
            el?.showPicker?.();
            el?.focus();
          }}
        >
          <CalendarDays size={12} style={{ verticalAlign: "middle" }} /> בחירת
          שבוע
        </button>
        <select
          ref={selectRef}
          className={styles.hiddenWeekSelect}
          value={weekSundayISO}
          disabled={disabled}
          onChange={(e) => onSelectWeek(e.target.value)}
          aria-label="בחירת שבוע"
        >
          {weekOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <div className={styles.weekMetaRow}>
          {weekSundayISO === currentSunday ? (
            <span>{TEMPORAL_LABEL.current}</span>
          ) : (
            <Link
              href={`/budgets?week=${currentSunday}`}
              className={styles.returnWeek}
            >
              חזרה לשבוע הנוכחי
            </Link>
          )}
        </div>
      </div>

      <IconButton
        label="שבוע הבא"
        size="sm"
        disabled={disabled}
        onClick={() => onSelectWeek(shiftWeekSunday(weekSundayISO, 1))}
      >
        <ChevronLeft size={18} aria-hidden />
      </IconButton>
    </div>
  );
}

function BudgetConfigDialog({
  open,
  title,
  rangeLabel,
  amount,
  onAmountChange,
  hint,
  placeholder,
  onClose,
  onSubmit,
  pending,
}: {
  open: boolean;
  title: string;
  rangeLabel: string;
  amount: string;
  onAmountChange: (v: string) => void;
  hint: string;
  placeholder: string;
  onClose: () => void;
  onSubmit: () => void;
  pending: boolean;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <div className={styles.dialogFooter}>
          <Button variant="ghost" onClick={onClose}>
            ביטול
          </Button>
          <Button variant="primary" onClick={onSubmit} disabled={pending}>
            שמירה
          </Button>
        </div>
      }
    >
      <p className={styles.dialogRange}>{rangeLabel}</p>
      <Input
        label="סכום (₪)"
        value={amount}
        onChange={(e) => onAmountChange(e.target.value)}
        inputMode="decimal"
        placeholder={placeholder}
        hint={hint}
      />
    </Dialog>
  );
}