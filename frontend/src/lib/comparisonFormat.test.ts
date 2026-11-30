import type { Comparison } from "../api/comparison";
import { changeTone, formatChange, isEmpty } from "./comparisonFormat";

const comparison: Comparison = {
  month: "2026-09",
  previousMonth: "2026-08",
  currency: "EUR",
  current: { spendingCents: 5000, incomeCents: 10000, netCents: 5000 },
  previous: { spendingCents: 4000, incomeCents: 10000, netCents: 6000 },
  change: {
    spendingCents: 1000,
    incomeCents: 0,
    netCents: -1000,
    spendingPercent: 25,
    incomePercent: 0,
  },
  largestCategory: null,
  categories: [],
  ratesApproximate: false,
  unconvertedCount: 0,
};
const noPrevious: Comparison = {
  ...comparison,
  previous: { spendingCents: 0, incomeCents: 0, netCents: 0 },
};

describe("comparisonFormat", () => {
  it("isEmpty is true only when both income and spending are zero", () => {
    expect(isEmpty(noPrevious.previous)).toBe(true);
    expect(isEmpty(comparison.previous)).toBe(false);
  });

  it("formatChange names the direction, the amount and the previous month", () => {
    expect(formatChange(1000, comparison)).toBe("↑ €10.00 vs August");
    expect(formatChange(-1000, comparison)).toBe("↓ €10.00 vs August");
    expect(formatChange(0, comparison)).toBe("no change vs August");
    expect(formatChange(1000, noPrevious)).toBe("no transactions in August");
  });

  it("changeTone is good when the change goes the better way, bad otherwise, none without a comparison", () => {
    expect(changeTone(1000, comparison, false)).toBe("bad");
    expect(changeTone(-1000, comparison, false)).toBe("good");
    expect(changeTone(1000, comparison, true)).toBe("good");
    expect(changeTone(0, comparison, true)).toBeUndefined();
    expect(changeTone(1000, noPrevious, true)).toBeUndefined();
  });
});
