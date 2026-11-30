export type CategorizedAmount = { category: string; amountCents: number };

export type LargestCategory = {
  category: string;
  spendingCents: number;
  percent: number; // of the month's spending, rounded to one decimal
};

// The category with the most spending in the given rows, which are one month's converted
// transactions. Money out is negative, so spending is the negated sum. Income is not spending and a
// refund in a category gives its spending back, as in computeCategoryChanges. A tie goes to the
// category that comes first alphabetically. Null when no category has spending above zero.
export function largestCategory(rows: CategorizedAmount[]): LargestCategory | null {
  const spend = new Map<string, number>();
  for (const { category, amountCents } of rows) {
    if (category === 'income') continue;
    spend.set(category, (spend.get(category) ?? 0) - amountCents);
  }

  let total = 0;
  let largest: { category: string; spendingCents: number } | null = null;
  for (const [category, spendingCents] of [...spend.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    total += spendingCents;
    if (spendingCents > 0 && (!largest || spendingCents > largest.spendingCents)) {
      largest = { category, spendingCents };
    }
  }
  if (!largest || total <= 0) return null;

  return { ...largest, percent: Math.round((largest.spendingCents / total) * 1000) / 10 };
}
