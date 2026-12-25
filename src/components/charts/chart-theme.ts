"use client";

import { useOptionalTheme } from "@/components/providers/ThemeProvider";
import type { ThemePreference } from "@/lib/user/theme";

/** SVG attributes need concrete colors; keep in sync with the --chart-* tokens. */
export type ChartPalette = {
  grid: string;
  axis: string;
  cursor: string;
  income: string;
  incomeTop: string;
  expense: string;
  expenseTop: string;
  balance: string;
  balanceFillOpacity: number;
  savings: string;
  investment: string;
  remaining: string;
  zeroLine: string;
};

export const CHART_PALETTES: Record<ThemePreference, ChartPalette> = {
  dark: {
    grid: "rgb(71 88 112 / 0.45)",
    axis: "#94a3b8",
    cursor: "rgb(255 255 255 / 0.04)",
    income: "#39e58c",
    incomeTop: "#5ef0a8",
    expense: "#ff627d",
    expenseTop: "#ff8a9d",
    balance: "#39e58c",
    balanceFillOpacity: 0.35,
    savings: "#49b5ff",
    investment: "#b779ff",
    remaining: "#39e58c",
    zeroLine: "#94a3b8",
  },
  light: {
    grid: "rgb(100 116 139 / 0.22)",
    axis: "#56657a",
    cursor: "rgb(23 35 49 / 0.05)",
    income: "#12834f",
    incomeTop: "#2fa86d",
    expense: "#c8334f",
    expenseTop: "#e0607a",
    balance: "#12834f",
    balanceFillOpacity: 0.22,
    savings: "#176db7",
    investment: "#8050c2",
    remaining: "#12834f",
    zeroLine: "#56657a",
  },
};

export function useChartTheme(): ChartPalette {
  return CHART_PALETTES[useOptionalTheme()];
}