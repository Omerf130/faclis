"use client";

import type { CSSProperties, ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { CheckCircle2, Pencil, PiggyBank, Plus, TrendingUp, Wallet } from "lucide-react";
import { CategoryIcon } from "@/lib/icons/category-icons";
import { formatIlsFromAgorot } from "@/lib/domain/money";
import type { MonthlyBudgetSnapshot } from "@/lib/finance/monthly-budget-service";
import {
  disableDefaultMonthlyPlanAction,
  listEligibleCategoriesForPlan,
  resetMonthOverridePlanAction,
  setDefaultMonthlyPlanAction,
  setMonthOverridePlanAction,
} from "@/app/actions/monthly-budget";
import { Button } from "@/components/ui/Button/Button";
import { Card } from "@/components/ui/Card/Card";
import { Dialog } from "@/components/ui/Dialog/Dialog";
import { IconButton } from "@/components/ui/IconButton/IconButton";
import { Input } from "@/components/ui/Input/Input";
import { Select } from "@/components/ui/Select/Select";
import { OverflowMenu, type OverflowMenuItem } from "./OverflowMenu";
import {
  EXPENSE_STATUS_LABEL,
  clampBarWidth,
  utilizationLabel,
} from "./expense-status";
import styles from "./MonthlyBudgetTab.module.scss";

type PlanKind = "expense" | "savings" | "investment";
type GoalTone = "savings" | "investment";

type Props = { snapshot: MonthlyBudgetSnapshot };

type DialogState = null | {
  mode: "default" | "month";
  planKind: PlanKind;
  categoryId: string;
  amount: string;
};

export function MonthlyBudgetTab({ snapshot }: Props) {
  const monthKey = snapshot.monthKey;
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);

  const configuredExpenses = snapshot.expenseCategories.filter(
    (c) => c.resolved.configured,
  );

  const barWidth = useMemo(
    () => clampBarWidth(snapshot.expenseOverview.utilizationPercent),
    [snapshot.expenseOverview.utilizationPercent],
  );

  const openConfigure = async (planKind: PlanKind, categoryId?: string) => {
    const cats = await listEligibleCategoriesForPlan(planKind);
    setDialog({
      mode: "month",
      planKind,
      categoryId: categoryId ?? cats[0]?.id ?? "",
      amount: "",
    });
  };

  const submitDialog = (asDefault: boolean) => {
    if (!dialog) return;
    setError(null);
    const fd = new FormData();
    fd.set("categoryId", dialog.categoryId);
    fd.set("planKind", dialog.planKind);
    fd.set("amount", dialog.amount);
    if (asDefault) {
      fd.set("effectiveFromMonthKey", monthKey);
    } else {
      fd.set("monthKey", monthKey);
    }
    startTransition(async () => {
      const res = asDefault
        ? await setDefaultMonthlyPlanAction(fd)
        : await setMonthOverridePlanAction(fd);
      if (!res.ok) {
        setError(res.errorHe);
        return;
      }
      setDialog(null);
      router.refresh();
    });
  };

  const resetOverride = (categoryId: string) => {
    startTransition(async () => {
      await resetMonthOverridePlanAction(categoryId, monthKey);
      router.refresh();
    });
  };

  const disableDefault = (categoryId: string) => {
    const fd = new FormData();
    fd.set("categoryId", categoryId);
    fd.set("effectiveFromMonthKey", monthKey);
    startTransition(async () => {
      await disableDefaultMonthlyPlanAction(fd);
      router.refresh();
    });
  };

  return (
    <div className={styles.panel}>
      <p className={styles.monthHint}>
        חודש דיווח: <strong>{snapshot.monthLabelHe}</strong>
      </p>

      {error ? (
        <p className={styles.errorText} role="alert">
          {error}
        </p>
      ) : null}

      {configuredExpenses.length === 0 ? (
        <EmptyPlanCard
          tone="expense"
          icon={<Wallet size={20} />}
          title="בוא נתכנן את ההוצאות החודשיות שלך"
          description="הגדר תקציבים לפי קטגוריות ועקוב אחר ההוצאות שלך."
          actionLabel="הגדרת תקציב"
          pending={pending}
          onAction={() => openConfigure("expense")}
        />
      ) : (
        <ExpenseOverview
          snapshot={snapshot}
          barWidth={barWidth}
          pending={pending}
          onAdd={() => openConfigure("expense")}
        />
      )}

      {configuredExpenses.length > 0 ? (
        <section aria-labelledby="expense-categories-title">
          <h2 id="expense-categories-title" className={styles.sectionTitle}>
            תקציבי הוצאות לפי קטגוריה
          </h2>
          <ul className={styles.cardGrid}>
            {configuredExpenses.map((row) => (
              <ExpenseCategoryCard
                key={row.categoryId}
                row={row}
                pending={pending}
                onEdit={() =>
                  setDialog({
                    mode: row.hasOverride ? "month" : "default",
                    planKind: "expense",
                    categoryId: row.categoryId,
                    amount: String(row.metrics.budgetAgorot / 100),
                  })
                }
                onReset={() => resetOverride(row.categoryId)}
                onDisable={() => disableDefault(row.categoryId)}
              />
            ))}
          </ul>
        </section>
      ) : null}

      <div className={styles.goalsGrid}>
        <GoalsSection
          tone="savings"
          title="יעדי חיסכון"
          icon={<PiggyBank size={18} />}
          emptyTitle="תכנן את החיסכון שלך"
          emptyDescription="קבע יעד חיסכון חודשי ועקוב אחר ההפקדות בפועל."
          goals={snapshot.savingsGoals}
          onAdd={() => openConfigure("savings")}
          pending={pending}
          onEdit={(id, amount) =>
            setDialog({
              mode: "month",
              planKind: "savings",
              categoryId: id,
              amount,
            })
          }
          onReset={resetOverride}
        />

        <GoalsSection
          tone="investment"
          title="יעדי השקעה"
          icon={<TrendingUp size={18} />}
          emptyTitle="תכנן את ההשקעות שלך"
          emptyDescription="קבע יעד השקעה חודשי ועקוב אחר ההשקעות בפועל."
          goals={snapshot.investmentGoals}
          onAdd={() => openConfigure("investment")}
          pending={pending}
          onEdit={(id, amount) =>
            setDialog({
              mode: "month",
              planKind: "investment",
              categoryId: id,
              amount,
            })
          }
          onReset={resetOverride}
        />
      </div>

      <ConfigDialog
        dialog={dialog}
        monthLabel={snapshot.monthLabelHe}
        pending={pending}
        onClose={() => setDialog(null)}
        onChange={(patch) =>
          setDialog((d) => (d ? { ...d, ...patch } : d))
        }
        onSubmitMonth={() => submitDialog(false)}
        onSubmitDefault={() => submitDialog(true)}
      />
    </div>
  );
}

function ExpenseOverview({
  snapshot,
  barWidth,
  pending,
  onAdd,
}: {
  snapshot: MonthlyBudgetSnapshot;
  barWidth: number;
  pending: boolean;
  onAdd: () => void;
}) {
  const o = snapshot.expenseOverview;
  const status = o.overallStatus === "none" ? "within" : o.overallStatus;
  const isDeficit = o.remainingAgorot < 0;

  return (
    <Card padding="md" className={styles.overviewCard}>
      <header className={styles.overviewHeader}>
        <div className={styles.overviewTitleGroup}>
          <span className={[styles.iconBadge, styles.tone_expense].join(" ")} aria-hidden>
            <Wallet size={18} />
          </span>
          <h2 className={styles.overviewTitle}>סקירת תקציב הוצאות</h2>
        </div>
        <Button variant="primary" size="sm" disabled={pending} onClick={onAdd}>
          <Plus size={14} aria-hidden />
          הגדרת תקציב
        </Button>
      </header>

      <div className={styles.overviewHero}>
        <span className={styles.heroLabel}>
          {isDeficit ? "חריגה מתקציבי ההוצאות" : "נותר בתקציבי ההוצאות"}
        </span>
        <p
          className={[
            styles.heroAmount,
            isDeficit ? styles.amountNegative : styles.amountPositive,
          ].join(" ")}
        >
          {formatIlsFromAgorot(o.remainingAgorot)}
        </p>
        <span className={styles.heroNote}>
          יתרת התקציבים המתוכננים בלבד — אינה יתרת המזומנים הזמינה.
        </span>
      </div>

      <dl className={styles.metricGrid}>
        <div className={styles.metricBlock}>
          <dt>תקציב מתוכנן</dt>
          <dd>{formatIlsFromAgorot(o.totalBudgetAgorot)}</dd>
        </div>
        <div className={styles.metricBlock}>
          <dt>הוצאות בפועל</dt>
          <dd>{formatIlsFromAgorot(o.actualInBudgetedAgorot)}</dd>
        </div>
        <div className={styles.metricBlock}>
          <dt>אחוז ניצול</dt>
          <dd>{utilizationLabel(o.utilizationPercent)}</dd>
        </div>
      </dl>

      <ProgressBar
        width={barWidth}
        fillClass={styles[`fill_${status}`]}
        label={`ניצול תקציבי ההוצאות: ${utilizationLabel(o.utilizationPercent)}`}
        valueNow={o.utilizationPercent}
      />

      <ul className={styles.statusSummary} aria-label="מצב קטגוריות">
        <StatusCount status="within" count={o.withinCount} />
        <StatusCount status="approaching" count={o.approachingCount} />
        <StatusCount status="utilized" count={o.utilizedCount} />
        <StatusCount status="exceeded" count={o.exceededCount} />
      </ul>

      {o.unbudgetedExpenseAgorot > 0 ? (
        <p className={styles.unbudgetedNote}>
          הוצאות בקטגוריות ללא תקציב (לא נכללות בסקירה):{" "}
          <strong>{formatIlsFromAgorot(o.unbudgetedExpenseAgorot)}</strong>
        </p>
      ) : null}
    </Card>
  );
}

function StatusCount({
  status,
  count,
}: {
  status: keyof typeof EXPENSE_STATUS_LABEL;
  count: number;
}) {
  return (
    <li className={[styles.statusChip, styles[`chip_${status}`]].join(" ")}>
      <span className={styles.statusDot} aria-hidden />
      {EXPENSE_STATUS_LABEL[status]}
      <strong>{count}</strong>
    </li>
  );
}

function ExpenseCategoryCard({
  row,
  pending,
  onEdit,
  onReset,
  onDisable,
}: {
  row: MonthlyBudgetSnapshot["expenseCategories"][number];
  pending: boolean;
  onEdit: () => void;
  onReset: () => void;
  onDisable: () => void;
}) {
  const m = row.metrics;
  const isDeficit = m.remainingAgorot < 0;
  const menuItems: OverflowMenuItem[] = [
    ...(row.hasOverride
      ? [{ label: "איפוס לתקציב הקבוע", onSelect: onReset }]
      : []),
    { label: "ביטול תקציב", onSelect: onDisable, tone: "danger" as const },
  ];

  return (
    <li className={styles.planCard}>
      <div className={styles.cardHead}>
        <span className={styles.cardTitle}>
          <CategoryIcon iconKey={row.iconKey} />
          <span>
            {row.nameHe}
            {row.archived ? " (ארכיון)" : ""}
          </span>
        </span>
        <div className={styles.cardActions}>
          <IconButton
            size="sm"
            label={`עריכת תקציב ${row.nameHe}`}
            disabled={pending}
            onClick={onEdit}
          >
            <Pencil size={14} aria-hidden />
          </IconButton>
          <OverflowMenu
            label={`פעולות נוספות עבור ${row.nameHe}`}
            items={menuItems}
            disabled={pending}
          />
        </div>
      </div>

      <div className={styles.cardAmounts}>
        <p className={styles.cardAmount}>{formatIlsFromAgorot(m.actualAgorot)}</p>
        <span className={styles.cardOf}>
          מתוך תקציב של {formatIlsFromAgorot(m.budgetAgorot)}
        </span>
      </div>

      <ProgressBar
        width={clampBarWidth(m.utilizationPercent)}
        fillClass={styles[`fill_${m.status}`]}
        label={`ניצול ${row.nameHe}: ${utilizationLabel(m.utilizationPercent)}`}
        valueNow={m.utilizationPercent}
      />

      <div className={styles.cardFooter}>
        <span>
          {isDeficit ? "חריגה" : "נותר"}:{" "}
          <strong className={isDeficit ? styles.amountNegative : undefined}>
            {formatIlsFromAgorot(m.remainingAgorot)}
          </strong>
        </span>
        <span className={[styles.statusText, styles[`text_${m.status}`]].join(" ")}>
          {utilizationLabel(m.utilizationPercent)} · {EXPENSE_STATUS_LABEL[m.status]}
        </span>
      </div>
      <span className={styles.configTag}>
        {row.hasOverride ? "תקציב מותאם לחודש" : "תקציב קבוע"}
      </span>
    </li>
  );
}

function GoalsSection({
  tone,
  title,
  icon,
  emptyTitle,
  emptyDescription,
  goals,
  onAdd,
  pending,
  onEdit,
  onReset,
}: {
  tone: GoalTone;
  title: string;
  icon: ReactNode;
  emptyTitle: string;
  emptyDescription: string;
  goals: MonthlyBudgetSnapshot["savingsGoals"];
  onAdd: () => void;
  pending: boolean;
  onEdit: (categoryId: string, amount: string) => void;
  onReset: (categoryId: string) => void;
}) {
  const headingId = `${tone}-goals-title`;
  return (
    <section
      className={[styles.goalSection, styles[`tone_${tone}`]].join(" ")}
      aria-labelledby={headingId}
    >
      <header className={styles.goalHeader}>
        <h2 id={headingId} className={styles.sectionTitle}>
          {title}
        </h2>
        {goals.length > 0 ? (
          <button
            type="button"
            className={styles.toneAction}
            disabled={pending}
            onClick={onAdd}
          >
            <Plus size={14} aria-hidden />
            הגדרת יעד
          </button>
        ) : null}
      </header>
      {goals.length === 0 ? (
        <EmptyPlanCard
          tone={tone}
          icon={icon}
          title={emptyTitle}
          description={emptyDescription}
          actionLabel="הגדרת יעד"
          pending={pending}
          onAction={onAdd}
        />
      ) : (
        <ul className={styles.goalList}>
          {goals.map((g) => (
            <GoalCard
              key={g.categoryId}
              g={g}
              pending={pending}
              onEdit={() => onEdit(g.categoryId, String(g.metrics.goalAgorot / 100))}
              onReset={() => onReset(g.categoryId)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function GoalCard({
  g,
  pending,
  onEdit,
  onReset,
}: {
  g: MonthlyBudgetSnapshot["savingsGoals"][number];
  pending: boolean;
  onEdit: () => void;
  onReset: () => void;
}) {
  const m = g.metrics;
  return (
    <li className={styles.planCard}>
      <div className={styles.cardHead}>
        <span className={styles.cardTitle}>
          <CategoryIcon iconKey={g.iconKey} />
          <span>
            {g.nameHe}
            {g.archived ? " (ארכיון)" : ""}
          </span>
        </span>
        <div className={styles.cardActions}>
          <IconButton
            size="sm"
            label={`עריכת יעד ${g.nameHe}`}
            disabled={pending}
            onClick={onEdit}
          >
            <Pencil size={14} aria-hidden />
          </IconButton>
          {g.hasOverride ? (
            <OverflowMenu
              label={`פעולות נוספות עבור ${g.nameHe}`}
              items={[{ label: "איפוס ליעד הקבוע", onSelect: onReset }]}
              disabled={pending}
            />
          ) : null}
        </div>
      </div>

      <div className={styles.cardAmounts}>
        <p className={[styles.cardAmount, styles.toneText].join(" ")}>
          {formatIlsFromAgorot(m.actualAgorot)}
        </p>
        <span className={styles.cardOf}>
          מתוך יעד של {formatIlsFromAgorot(m.goalAgorot)}
        </span>
      </div>

      <ProgressBar
        width={clampBarWidth(m.completionPercent)}
        fillClass={styles.fill_tone}
        label={`השלמת יעד ${g.nameHe}: ${utilizationLabel(m.completionPercent)}`}
        valueNow={m.completionPercent}
      />

      <div className={styles.cardFooter}>
        <span>
          {m.achieved ? (
            "היעד הושג"
          ) : (
            <>
              נותר להשגת היעד:{" "}
              <strong>{formatIlsFromAgorot(m.remainingToGoalAgorot)}</strong>
            </>
          )}
        </span>
        <span className={[styles.statusText, styles.toneText].join(" ")}>
          {m.achieved ? <CheckCircle2 size={13} aria-hidden /> : null}
          {utilizationLabel(m.completionPercent)} · {m.achieved ? "הושג" : "בתהליך"}
        </span>
      </div>
      <span className={styles.configTag}>
        {g.hasOverride ? "יעד מותאם לחודש" : "יעד קבוע"}
      </span>
    </li>
  );
}

function EmptyPlanCard({
  tone,
  icon,
  title,
  description,
  actionLabel,
  pending,
  onAction,
}: {
  tone: PlanKind;
  icon: ReactNode;
  title: string;
  description: string;
  actionLabel: string;
  pending: boolean;
  onAction: () => void;
}) {
  return (
    <div className={[styles.emptyCard, styles[`tone_${tone}`]].join(" ")}>
      <span className={[styles.iconBadge, styles[`tone_${tone}`]].join(" ")} aria-hidden>
        {icon}
      </span>
      <div className={styles.emptyBody}>
        <h3 className={styles.emptyTitle}>{title}</h3>
        <p className={styles.emptyDesc}>{description}</p>
        {tone === "expense" ? (
          <Button variant="primary" size="sm" disabled={pending} onClick={onAction}>
            {actionLabel}
          </Button>
        ) : (
          <button
            type="button"
            className={styles.toneAction}
            disabled={pending}
            onClick={onAction}
          >
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}

function ProgressBar({
  width,
  fillClass,
  label,
  valueNow,
}: {
  width: number;
  fillClass?: string;
  label: string;
  valueNow: number | null;
}) {
  return (
    <div
      className={styles.barTrack}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={valueNow === null ? 0 : Math.round(Math.min(100, valueNow))}
      aria-valuetext={utilizationLabel(valueNow)}
    >
      <div
        className={[styles.barFill, fillClass].filter(Boolean).join(" ")}
        style={{ width: `${width}%` } as CSSProperties}
      />
    </div>
  );
}

function ConfigDialog({
  dialog,
  monthLabel,
  pending,
  onClose,
  onChange,
  onSubmitMonth,
  onSubmitDefault,
}: {
  dialog: DialogState;
  monthLabel: string;
  pending: boolean;
  onClose: () => void;
  onChange: (p: Partial<NonNullable<DialogState>>) => void;
  onSubmitMonth: () => void;
  onSubmitDefault: () => void;
}) {
  const [categories, setCategories] = useState<
    { id: string; nameHe: string }[]
  >([]);

  useMemo(() => {
    if (!dialog) return;
    listEligibleCategoriesForPlan(dialog.planKind).then((c) =>
      setCategories(c.map((x) => ({ id: x.id, nameHe: x.nameHe }))),
    );
  }, [dialog?.planKind]);

  if (!dialog) return null;

  const title =
    dialog.planKind === "expense"
      ? "תקציב חודשי להוצאות"
      : dialog.planKind === "savings"
        ? "יעד חיסכון"
        : "יעד השקעה";

  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      footer={
        <div className={styles.dialogFooter}>
          <Button variant="ghost" onClick={onClose}>
            ביטול
          </Button>
          <Button variant="secondary" disabled={pending} onClick={onSubmitDefault}>
            תקציב קבוע
          </Button>
          <Button variant="primary" disabled={pending} onClick={onSubmitMonth}>
            {monthLabel} בלבד
          </Button>
        </div>
      }
    >
      <p className={styles.monthHint}>חודש: {monthLabel}</p>
      <Select
        label="קטגוריה"
        value={dialog.categoryId}
        onChange={(e) => onChange({ categoryId: e.target.value })}
      >
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nameHe}
          </option>
        ))}
      </Select>
      <Input
        label="סכום (₪)"
        inputMode="decimal"
        placeholder="1500"
        value={dialog.amount}
        onChange={(e) => onChange({ amount: e.target.value })}
        hint="ניתן להגדיר 0 ₪ במפורש. תקציב קבוע יחול מהחודש הנבחר ואילך."
      />
    </Dialog>
  );
}