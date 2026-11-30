import type { Comparison, Totals } from "../api/comparison";
import type { Tone } from "../components/StatCard/StatCard";
import { formatMoney } from "./money";
import { formatMonthName } from "./months";

// Wording and colours for a month compared with the one before it. Shared by the Overview and
// the Insights summary cards, so both say the same thing about the same numbers.

export function isEmpty(totals: Totals): boolean {
  return totals.incomeCents === 0 && totals.spendingCents === 0;
}

export function formatChange(
  changeCents: number,
  comparison: Comparison
): string {
  const previousName = formatMonthName(comparison.previousMonth);
  if (isEmpty(comparison.previous)) return `no transactions in ${previousName}`;
  if (changeCents === 0) return `no change vs ${previousName}`;
  const arrow = changeCents > 0 ? "↑" : "↓";
  return `${arrow} ${formatMoney(
    Math.abs(changeCents),
    comparison.currency
  )} vs ${previousName}`;
}

// Green for good news, red for bad news. Nothing when the value did not move or there is no
// previous month to compare with. The arrow and the words carry the meaning too.
export function changeTone(
  change: number, // only the sign matters: cents or percent
  comparison: Comparison,
  higherIsBetter: boolean
): Tone | undefined {
  if (change === 0 || isEmpty(comparison.previous)) return undefined;
  return change > 0 === higherIsBetter ? "good" : "bad";
}
