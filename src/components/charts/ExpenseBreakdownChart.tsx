"use client";

import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import type { CategoryExpenseSlice } from "@/lib/finance/aggregations";
import { formatIlsFromAgorot } from "@/lib/domain/money";
import styles from "@/components/charts/Charts.module.scss";

type Props = {
  slices: CategoryExpenseSlice[];
  totalDisplay: string;
};

export function ExpenseBreakdownChart({ slices, totalDisplay }: Props) {
  if (slices.length === 0) {
    return (
      <p className={styles.tooltipTitle}>אין הוצאות לחודש זה</p>
    );
  }

  const data = slices.map((s) => ({
    name: s.nameHe,
    value: s.agorot,
    color: s.color,
    percent: s.percent,
  }));

  return (
    <div className={styles.donutLayout}>
      <div className={styles.donutRelative}>
        <ResponsiveContainer width="100%" height={220}>
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="62%"
              outerRadius="88%"
              paddingAngle={2}
              stroke="none"
            >
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.[0]) return null;
                const p = payload[0].payload as (typeof data)[0];
                return (
                  <div className={styles.tooltip}>
                    <p className={styles.tooltipTitle}>{p.name}</p>
                    <p className={styles.tooltipRow}>
                      <span>{p.percent}%</span>
                      <span>
                        {formatIlsFromAgorot(p.value as import("@/lib/domain/money").Agorot)}
                      </span>
                    </p>
                  </div>
                );
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className={styles.donutCenter}>
          <span className={styles.donutCenterLabel}>סה״כ הוצאות</span>
          <span className={styles.donutCenterValue}>{totalDisplay}</span>
        </div>
      </div>
      <ul className={styles.legendList} aria-label="פירוט קטגוריות">
        {slices.map((s) => (
          <li key={s.categoryId} className={styles.legendItem}>
            <span className={styles.legendLabel}>
              <span
                className={styles.legendDot}
                style={{ background: s.color }}
                aria-hidden
              />
              {s.nameHe}
            </span>
            <span>
              {s.percent}% · {formatIlsFromAgorot(s.agorot)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}