"use client";

import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartTheme } from "@/components/charts/chart-theme";
import { agorotToChartIls, formatChartTooltipFromAgorot, formatChartYAxisIls } from "@/lib/charts/presentation";
import chart from "@/components/charts/Charts.module.scss";
import styles from "../ReportsView.module.scss";

type Point = { label: string; partial: boolean; first: number | null; second?: number | null; combined?: number | null };
type Mode = "income" | "expense" | "monthly" | "cumulative" | "rate";

export function AnalyticsChart({ mode, points }: { mode: Mode; points: Point[] }) {
  const palette = useChartTheme();
  const percent = mode === "rate";
  const series = mode === "income" || mode === "expense"
    ? [{ key: "first", name: mode === "income" ? "הכנסות" : "הוצאות", color: palette[mode] }]
    : [
        { key: "first", name: "חיסכון", color: palette.savings },
        { key: "second", name: "השקעות", color: palette.investment },
        ...(percent ? [{ key: "combined", name: "יחד", color: palette.axis }] : []),
      ];
  const useLines = points.length > 1 && (percent || mode === "cumulative");
  const data = points.map((p) => ({ ...p, month: `${p.label}${p.partial ? "*" : ""}` }));
  const missing = percent ? points.filter((p) => p.combined === null) : [];
  if (missing.length === points.length) {
    return <p className={styles.chartNote}>אין הכנסה בחודשים שנבחרו, ולכן לא ניתן לחשב שיעור הפקדות.</p>;
  }
  return (
    <div className={chart.chartWrap}>
      <ResponsiveContainer width="100%" height={220}>
        <ComposedChart data={data} margin={{ top: 10, right: 14, left: 2, bottom: 0 }}>
          <CartesianGrid stroke={palette.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="month" tick={{ fill: palette.axis, fontSize: 11 }} tickLine={false} axisLine={false} />
          <YAxis
            tick={{ fill: palette.axis, fontSize: 11 }} tickLine={false} axisLine={false}
            width={54} tickFormatter={(v: number) => percent ? `${v}%` : formatChartYAxisIls(agorotToChartIls(v))}
          />
          <Tooltip
            cursor={useLines ? { stroke: palette.grid } : { fill: palette.cursor }}
            content={({ active, payload, label }) => !active || !payload?.length ? null : (
              <div className={chart.tooltip}>
                <p className={chart.tooltipTitle}>{label}</p>
                {payload.map((p) => (
                  <div key={String(p.dataKey)} className={chart.tooltipRow}>
                    <span style={{ color: p.color }}>{p.name}</span>
                    <bdi>{percent ? `${p.value}%` : formatChartTooltipFromAgorot(Number(p.value))}</bdi>
                  </div>
                ))}
              </div>
            )}
          />
          {series.map(({ key, color, name }) => useLines ? (
            <Line
              key={key} dataKey={key} name={name} type="linear" stroke={color} strokeWidth={2}
              strokeDasharray={key === "combined" ? "4 3" : undefined}
              dot={{ r: 3, fill: color }} connectNulls={false} isAnimationActive={false}
            />
          ) : (
            <Bar key={key} dataKey={key} name={name} fill={color} maxBarSize={46} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          ))}
        </ComposedChart>
      </ResponsiveContainer>
      <ul className={styles.chartLegend}>
        {series.length > 1 && series.map((s) => (
          <li key={s.key}><span className={chart.legendDot} style={{ background: s.color }} />{s.name}</li>
        ))}
        {points.some((p) => p.partial) && <li>* חודש חלקי</li>}
      </ul>
      {missing.length > 0 && <p className={styles.chartNote}>ללא הכנסה, אין שיעור לחישוב: {missing.map((p) => p.label).join(" · ")}</p>}
    </div>
  );
}
