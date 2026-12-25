"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  agorotToChartIls,
  formatChartTooltipFromAgorot,
  formatChartYAxisIls,
} from "@/lib/charts/presentation";
import { useChartTheme } from "@/components/charts/chart-theme";
import styles from "@/components/charts/Charts.module.scss";

export type BalancePoint = {
  monthKey: string;
  labelShort: string;
  balance: number;
  partial: boolean;
};

export function ReportBalanceChart({ data }: { data: BalancePoint[] }) {
  const palette = useChartTheme();
  const chartData = data.map((d) => ({
    name: d.labelShort,
    balance: agorotToChartIls(d.balance),
    balanceAgorot: d.balance,
    partial: d.partial,
  }));

  return (
    <div className={styles.chartWrap}>
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={chartData} margin={{ top: 8, right: 8, left: 2, bottom: 0 }}>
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
            width={48}
          />
          <ReferenceLine y={0} stroke={palette.zeroLine} strokeWidth={1.5} />
          <Tooltip
            cursor={{ stroke: palette.grid }}
            content={({ active, payload, label }) => {
              if (!active || !payload?.[0]) return null;
              const row = payload[0].payload as (typeof chartData)[0];
              return (
                <div className={styles.tooltip}>
                  <p className={styles.tooltipTitle}>
                    {label}
                    {row.partial ? " · חודש חלקי" : ""}
                  </p>
                  <p className={styles.tooltipRow}>
                    <span>יתרה חודשית</span>
                    <span>{formatChartTooltipFromAgorot(row.balanceAgorot)}</span>
                  </p>
                </div>
              );
            }}
          />
          <Line
            type="monotone"
            dataKey="balance"
            stroke={palette.balance}
            strokeWidth={2}
            dot={(props) => {
              const { cx, cy, payload, index } = props as {
                cx: number;
                cy: number;
                index: number;
                payload: (typeof chartData)[0];
              };
              return (
                <circle
                  key={index}
                  cx={cx}
                  cy={cy}
                  r={3.5}
                  fill={payload.balanceAgorot < 0 ? palette.expense : palette.balance}
                  stroke="none"
                />
              );
            }}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}