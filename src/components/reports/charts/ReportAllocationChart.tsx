"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AllocationMonth } from "@/lib/reports/report-aggregation";
import { allocationChartYDomainTop } from "@/lib/charts/allocation-chart-layout";
import { formatChartTooltipFromAgorot } from "@/lib/charts/presentation";
import { useChartTheme, type ChartPalette } from "@/components/charts/chart-theme";
import styles from "@/components/charts/Charts.module.scss";
import reportStyles from "@/components/reports/ReportsView.module.scss";

type SeriesKey = "expensePct" | "savingsPct" | "investmentPct" | "remainingPct";

/** Single source for bar fills, legend markers and tooltip markers. */
function seriesFor(palette: ChartPalette): { key: SeriesKey; label: string; color: string }[] {
  return [
    { key: "expensePct", label: "הוצאות", color: palette.expense },
    { key: "savingsPct", label: "חסכונות", color: palette.savings },
    { key: "investmentPct", label: "השקעות", color: palette.investment },
    { key: "remainingPct", label: "יתרה שנותרה", color: palette.remaining },
  ];
}

function formatPct(v: number): string {
  return `${v.toLocaleString("he-IL", { maximumFractionDigits: 1 })}%`;
}

function Marker({ color }: { color: string }) {
  return <span className={styles.legendDot} style={{ background: color }} aria-hidden />;
}

export function ReportAllocationChart({ data }: { data: AllocationMonth[] }) {
  const palette = useChartTheme();
  const series = seriesFor(palette);
  const colorOf = (key: SeriesKey) => series.find((s) => s.key === key)!.color;

  const chartData = data.map((m) =>
    m.state === "allocated" || m.state === "deficit"
      ? {
          name: m.labelShort,
          expensePct: m.expensePct,
          savingsPct: m.savingsPct,
          investmentPct: m.investmentPct,
          remainingPct: m.remainingPct,
          month: m,
        }
      : { name: m.labelShort, expensePct: 0, savingsPct: 0, investmentPct: 0, remainingPct: 0, month: m },
  );
  const maxOutgoingPct = Math.max(
    0,
    ...data.map((m) => (m.state === "deficit" ? m.outgoingPct : 0)),
  );
  const top = allocationChartYDomainTop(maxOutgoingPct);
  const ticks = Array.from({ length: top / 25 + 1 }, (_, i) => i * 25);
  const barSize = data.length === 1 ? 64 : 28;

  return (
    <div className={styles.chartWrap}>
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={chartData} margin={{ top: 16, right: 12, left: 2, bottom: 0 }}>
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
            tickFormatter={(v: number) => `${v}%`}
            domain={[0, top]}
            ticks={ticks}
            width={44}
          />
          <ReferenceLine
            y={100}
            stroke={palette.zeroLine}
            strokeDasharray="4 3"
            label={{
              value: "100% מההכנסה",
              fill: palette.axis,
              fontSize: 10,
              position: "insideRight",
              offset: 6,
            }}
          />
          <Tooltip
            cursor={{ fill: palette.cursor }}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const m = (payload[0].payload as (typeof chartData)[0]).month;
              return (
                <div className={styles.tooltip}>
                  <p className={styles.tooltipTitle}>{label}</p>
                  <p className={styles.tooltipRow}>
                    <span>הכנסות</span>
                    <span>{formatChartTooltipFromAgorot(m.income)}</span>
                  </p>
                  {m.state === "allocated" || m.state === "deficit" ? (
                    <>
                      <TooltipRow color={colorOf("expensePct")} label="הוצאות" pct={m.expensePct} agorot={m.expense} />
                      <TooltipRow color={colorOf("savingsPct")} label="חסכונות" pct={m.savingsPct} agorot={m.savings} />
                      <TooltipRow
                        color={colorOf("investmentPct")}
                        label="השקעות"
                        pct={m.investmentPct}
                        agorot={m.investment}
                      />
                      {m.state === "deficit" ? (
                        <TooltipRow color={palette.expense} label="גירעון" pct={m.outgoingPct - 100} agorot={m.deficit} />
                      ) : (
                        <TooltipRow
                          color={colorOf("remainingPct")}
                          label="יתרה שנותרה"
                          pct={m.remainingPct}
                          agorot={m.income - m.outgoing}
                        />
                      )}
                    </>
                  ) : m.state === "no-income" ? (
                    <p className={styles.tooltipRow}>
                      <span>ללא הכנסה · יצאו</span>
                      <span>{formatChartTooltipFromAgorot(m.outgoing)}</span>
                    </p>
                  ) : (
                    <p className={styles.tooltipRow}>
                      <span>אין תנועות בחודש זה</span>
                    </p>
                  )}
                </div>
              );
            }}
          />
          {series.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.label}
              stackId="allocation"
              fill={s.color}
              barSize={barSize}
              radius={i === series.length - 1 ? [4, 4, 0, 0] : undefined}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
      <ul className={reportStyles.chartLegend} aria-label="מקרא">
        {series.map((s) => (
          <li key={s.key}>
            <Marker color={s.color} />
            {s.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

function TooltipRow({ color, label, pct, agorot }: { color: string; label: string; pct: number; agorot: number }) {
  return (
    <p className={styles.tooltipRow}>
      <span className={styles.legendLabel}>
        <Marker color={color} />
        {label}
      </span>
      <span>
        {formatPct(pct)} · {formatChartTooltipFromAgorot(agorot)}
      </span>
    </p>
  );
}