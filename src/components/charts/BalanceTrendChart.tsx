"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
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

export function BalanceTrendChart({ data }: Props) {
  const palette = useChartTheme();
  const chartData = data.map((d) => ({
    name: d.labelShort,
    available: agorotToChartIls(d.available),
    availableAgorot: d.available,
  }));

  return (
    <div className={styles.chartWrap}>
      <ResponsiveContainer width="100%" height={210}>
        <AreaChart
          data={chartData}
          margin={{ top: 8, right: 8, left: 2, bottom: 0 }}
        >
          <defs>
            <linearGradient id="balanceFill" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor={palette.balance}
                stopOpacity={palette.balanceFillOpacity}
              />
              <stop offset="100%" stopColor={palette.balance} stopOpacity={0} />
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
            content={({ active, payload, label }) => {
              if (!active || !payload?.[0]) return null;
              const row = payload[0].payload as (typeof chartData)[0];
              return (
                <div className={styles.tooltip}>
                  <p className={styles.tooltipTitle}>{label}</p>
                  <p className={styles.tooltipRow}>
                    <span>יתרה זמינה</span>
                    <span>
                      {formatChartTooltipFromAgorot(row.availableAgorot)}
                    </span>
                  </p>
                </div>
              );
            }}
          />
          <Area
            type="monotone"
            dataKey="available"
            stroke={palette.balance}
            strokeWidth={2}
            fill="url(#balanceFill)"
            dot={false}
            activeDot={{ r: 4 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}