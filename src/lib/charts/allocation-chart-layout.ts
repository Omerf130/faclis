/** Y-axis ceiling for the allocation chart (% of income). Headroom keeps the 100% reference label visible. */
export function allocationChartYDomainTop(maxOutgoingPct: number): number {
  const maxPct = Math.max(100, maxOutgoingPct);
  return Math.ceil((maxPct * 1.12) / 25) * 25;
}