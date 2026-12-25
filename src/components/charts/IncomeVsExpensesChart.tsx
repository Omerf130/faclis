"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import type { MonthSeriesPoint } from "@/lib/finance/aggregations";
import {
  agorotToChartIls,
  formatChartTooltipFromAgorot,
  formatChartYAxisIls,
} from "@/lib/charts/presentation";
import { useChartTheme } from "@/components/charts/chart-theme";
import styles from "@/components/charts/Charts.module.scss";

type Props = {
  data: MonthSeriesPoint[];
};

export function IncomeVsExpensesChart({ data }: Props) {
  const palette = useChartTheme();
  const chartData = data.map((d) => ({
    name: d.labelShort,
    income: agorotToChartIls(d.income),
    expense: agorotToChartIls(d.expense),
    incomeAgorot: d.income,
    expenseAgorot: d.expense,
  }));

  return (
    <div className={styles.chartWrap}>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart
          data={chartData}
          margin={{ top: 8, right: 8, left: 2, bottom: 0 }}
          barGap={4}
        >
          <defs>
            <linearGradient id="incomeBar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette.incomeTop} />
              <stop offset="100%" stopColor={palette.income} />
            </linearGradient>
            <linearGradient id="expenseBar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette.expenseTop} />
              <stop offset="100%" stopColor={palette.expense} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={palette.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fill: palette.axis, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: palette.axis, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={formatChartYAxisIls}
            width={44}
          />
          <Tooltip
            cursor={{ fill: palette.cursor }}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const row = payload[0].payload as (typeof chartData)[0];
              return (
                <div className={styles.tooltip}>
                  <p className={styles.tooltipTitle}>{label}</p>
                  <p className={styles.tooltipRow}>
                    <span>הכנסות</span>
                    <span>{formatChartTooltipFromAgorot(row.incomeAgorot)}</span>
                  </p>
                  <p className={styles.tooltipRow}>
                    <span>הוצאות</span>
                    <span>{formatChartTooltipFromAgorot(row.expenseAgorot)}</span>
                  </p>
                </div>
              );
            }}
          />
          <Legend
            formatter={(value) => (value === "income" ? "הכנסות" : "הוצאות")}
            wrapperStyle={{ fontSize: 12, color: palette.axis, paddingTop: 6 }}
          />
          <Bar
            dataKey="income"
            fill="url(#incomeBar)"
            radius={[4, 4, 0, 0]}
            maxBarSize={22}
          />
          <Bar
            dataKey="expense"
            fill="url(#expenseBar)"
            radius={[4, 4, 0, 0]}
            maxBarSize={22}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}