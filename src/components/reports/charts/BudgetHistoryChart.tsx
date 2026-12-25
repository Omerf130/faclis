"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartTheme } from "@/components/charts/chart-theme";
import { agorotToChartIls, formatChartTooltipFromAgorot, formatChartYAxisIls } from "@/lib/charts/presentation";
import styles from "@/components/charts/Charts.module.scss";
import reportStyles from "../ReportsView.module.scss";

type Point = { name: string; budget: number | null; spent: number | null; outside: number };

export function BudgetHistoryChart({ data }: { data: Point[] }) {
  const palette = useChartTheme();
  const series = [
    { key: "budget", label: "תקציב", color: palette.savings },
    { key: "spent", label: "הוצאות בקטגוריות מתוקצבות", color: palette.expense },
    { key: "outside", label: "הוצאות מחוץ לתקציב", color: palette.axis },
  ] as const;
  return (
    <div className={styles.chartWrap}>
      <ResponsiveContainer width="100%" height={225}>
        <BarChart data={data} margin={{ top: 8, right: 8, left: 2, bottom: 0 }} barGap="5%">
          <CartesianGrid stroke={palette.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: palette.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis
            tick={{ fill: palette.axis, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(value: number) => formatChartYAxisIls(agorotToChartIls(value))}
          />
          <Tooltip
            cursor={{ fill: palette.cursor }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const point = payload[0].payload as Point;
              return (
                <div className={styles.tooltip}>
                  <p className={styles.tooltipTitle}>{point.name}{point.budget === null && " · ללא תקציב"}</p>
                  {series.map(({ key, label, color }) => point[key] !== null && (
                    <p className={styles.tooltipRow} key={key}>
                      <span className={styles.legendLabel}>
                        <span className={styles.legendDot} style={{ background: color }} aria-hidden />{label}
                      </span>
                      <bdi dir="ltr">{formatChartTooltipFromAgorot(point[key])}</bdi>
                    </p>
                  ))}
                </div>
              );
            }}
          />
          {series.map(({ key, color, label }) => (
            <Bar key={key} dataKey={key} name={label} fill={color} maxBarSize={48} radius={[3, 3, 0, 0]} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
      <ul className={reportStyles.chartLegend} aria-label="מקרא">
        {series.map(({ key, label, color }) => (
          <li key={key}><span className={styles.legendDot} style={{ background: color }} aria-hidden />{label}</li>
        ))}
      </ul>
    </div>
  );
}
