import { deposits, type CategoryPerformance, type expenseSources, type MetricComparison } from "./report-aggregation";
import { comparisonTone, formatAgorot, type ComparisonTone } from "./report-format";
import { formatReportRangeHe } from "./report-period";
import type { ReportOverview } from "./report-service";
import type { BudgetReport } from "./budget-report";
import { shiftMonthKey } from "@/lib/finance/month-key";

export const INSIGHT_RULES = {
  limit: 5,
  minimumAgorot: 10_000,
  changePct: 10,
  categoryChangePct: 20,
  categorySharePct: 25,
  recurringSharePct: 30,
  depositRatePct: 5,
  trendMonths: 3,
  repeatedOverspendingMonths: 2,
} as const;

export type Insight = {
  id: string;
  tone: ComparisonTone | "savings" | "investment";
  text: string;
};

type MonthlySignals = {
  categories: Pick<BudgetReport["monthly"]["categories"][number], "nameHe" | "completedOver" | "completedExcess">[];
  months: Pick<BudgetReport["monthly"]["months"][number], "periodStatus" | "savings" | "investment">[];
};

function meaningfulChange(c: MetricComparison, threshold: number) {
  return c.previous > 0 && Math.abs(c.difference) >= INSIGHT_RULES.minimumAgorot &&
    Math.abs(c.difference) * 100 >= c.previous * threshold;
}

/** The caller supplies only comparisons from planComparison, never full-month extrapolations. */
export function financialInsights(
  overview: ReportOverview,
  expenses: CategoryPerformance[],
  sources: ReturnType<typeof expenseSources>,
  monthly?: MonthlySignals,
): Insight[] {
  const { totals, plan, comparison, buckets } = overview;
  if (!plan.currentCompared || !totals.transactionCount) return [];
  const rules = INSIGHT_RULES;
  const insights: Insight[] = [];
  // Priority order: deficit, aligned changes, sustained trends, then composition.
  if (totals.balance <= -rules.minimumAgorot) {
    insights.push({
      id: "deficit", tone: "negative",
      text: `ההוצאות וההפקדות יחד עלו על ההכנסות ב־${formatAgorot(-totals.balance)} בתקופה שנבחרה.`,
    });
  }
  const over = monthly?.categories.filter((c) => c.completedOver >= rules.repeatedOverspendingMonths &&
    c.completedExcess >= rules.minimumAgorot).sort((a, b) => b.completedExcess - a.completedExcess)[0];
  if (over) {
    insights.push({
      id: "budget", tone: "negative",
      text: `בקטגוריה ״${over.nameHe}״ נרשמה חריגה מהתקציב ב־${over.completedOver} חודשים מלאים. סך החריגות בחודשים אלה: ${formatAgorot(over.completedExcess)}.`,
    });
  }
  const aligned = comparison?.hasData && comparison.range.startISO === plan.previous?.startISO &&
    comparison.range.endISO === plan.previous.endISO && plan.currentCompared.endISO === plan.currentCutoffISO;
  if (aligned) {
    const previousLabel = formatReportRangeHe(comparison.range);
    function change(id: string, kind: "income" | "expense", subject: string, c: MetricComparison) {
      insights.push({
        id, tone: comparisonTone(kind, c),
        text: `${subject} ${c.difference > 0 ? "עלו" : "ירדו"} ב־${Math.abs(c.percent!)}% (${formatAgorot(Math.abs(c.difference))}) לעומת ${previousLabel}.`,
      });
    }
    for (const kind of ["expense", "income"] as const) {
      const c = comparison.metrics[kind];
      if (meaningfulChange(c, rules.changePct)) {
        change(kind, kind, kind === "income" ? "ההכנסות" : "ההוצאות הצרכניות", c);
      }
    }
    const changed = expenses.filter((row) =>
      meaningfulChange(row.comparison, rules.categoryChangePct) &&
      !(row.comparison.current === totals.expense && row.comparison.previous === comparison.totals.expense),
    ).sort((a, b) => Math.abs(b.comparison.difference) - Math.abs(a.comparison.difference))[0];
    if (changed) change("category", "expense", `ההוצאות בקטגוריה ״${changed.nameHe}״`, changed.comparison);
  }

  const recent = buckets.filter((b) => b.status === "complete" && b.endISO < overview.todayISO)
    .slice(-rules.trendMonths);
  if (recent.length === rules.trendMonths) {
    for (const kind of ["savings", "investment"] as const) {
      if (recent[0][kind] > 0 && recent.every((b, i) => i === 0 ||
        (shiftMonthKey(recent[i - 1].monthKey, 1) === b.monthKey &&
          b[kind] - recent[i - 1][kind] >= rules.minimumAgorot &&
          (b[kind] - recent[i - 1][kind]) * 100 >= recent[i - 1][kind] * rules.changePct))) {
        const first = recent[0];
        const last = recent[recent.length - 1];
        insights.push({
          id: kind, tone: kind,
          text: `ההפקדות ל${kind === "savings" ? "חיסכון" : "השקעות"} עלו במשך ${recent.length} חודשים מלאים ברצף, מ־${formatAgorot(first[kind])} ב${first.label} ל־${formatAgorot(last[kind])} ב${last.label}.`,
        });
      }
    }
  }
  if (monthly) {
    for (const kind of ["savings", "investment"] as const) {
      const completed = monthly.months.filter((m) =>
        m.periodStatus === "complete" && m[kind].configured && m[kind].goalAgorot > 0);
      const met = completed.filter((m) => m[kind].achieved);
      const deposited = met.reduce((sum, m) => sum + m[kind].actualAgorot, 0);
      if (deposited >= rules.minimumAgorot) {
        insights.push({
          id: `${kind}-goal`, tone: kind,
          text: `כל יעדי ה${kind === "savings" ? "חיסכון" : "השקעה"} הושגו ב־${met.length} מתוך ${completed.length} חודשים מלאים עם יעד חיובי. בחודשים שבהם הושגו היעדים הופקדו ${formatAgorot(deposited)} בקטגוריות היעד.`,
        });
      }
    }
  }
  const largest = expenses[0];
  if (largest && largest.comparison.current >= rules.minimumAgorot &&
      largest.comparison.current * 100 >= totals.expense * rules.categorySharePct &&
      largest.share !== null && largest.comparison.current !== expenses[1]?.comparison.current) {
    insights.push({
      id: "largest", tone: "neutral",
      text: `״${largest.nameHe}״ היא קטגוריית ההוצאה הגדולה ביותר: ${formatAgorot(largest.comparison.current)} (${largest.share}% מההוצאות הצרכניות).`,
    });
  }
  const { combined, rate } = deposits(totals);
  if (rate !== null && combined >= rules.minimumAgorot && combined * 100 >= totals.income * rules.depositRatePct) {
    insights.push({
      id: "rate", tone: "neutral",
      text: `ההפקדות לחיסכון ולהשקעות הסתכמו ב־${formatAgorot(combined)}, שהם ${rate}% מההכנסות בתקופה.`,
    });
  }
  if (sources.recurringShare !== null && sources.recurring >= rules.minimumAgorot &&
      sources.recurring * 100 >= totals.expense * rules.recurringSharePct) {
    insights.push({
      id: "recurring", tone: "neutral",
      text: `${sources.recurringShare}% מההוצאות הצרכניות (${formatAgorot(sources.recurring)}) נרשמו מתוך תנועות קבועות.`,
    });
  }
  return insights.slice(0, rules.limit);
}
