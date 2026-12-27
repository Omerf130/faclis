import { describe, expect, it } from "vitest";
import { allocationChartYDomainTop } from "@/lib/charts/allocation-chart-layout";

describe("allocationChartYDomainTop", () => {
  it("reserves headroom when outgoing stays at or below 100%", () => {
    expect(allocationChartYDomainTop(0)).toBe(125);
    expect(allocationChartYDomainTop(100)).toBe(125);
  });

  it("scales the axis when outgoing exceeds 100%", () => {
    expect(allocationChartYDomainTop(115)).toBe(150);
    expect(allocationChartYDomainTop(200)).toBe(225);
  });
});