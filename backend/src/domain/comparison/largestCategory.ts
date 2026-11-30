export type CategorizedAmount = { category: string; amountCents: number };

export type CategorySpending = {
  category: string;
  spendingCents: number;
  percent: number; // of the month's spending, rounded to one decimal
};

// The spending of every category in the given rows, which are one month's converted transactions,
// largest first. Money out is negative, so spending is the negated sum. Income is not spending and
// a refund in a category gives its spending back, as in computeCategoryChanges. A tie goes to the
// category that comes first alphabetically. A category with no spending above zero is left out, and
// so is everything when the month's total is not above zero.
export function categoryBreakdown(rows: CategorizedAmount[]): CategorySpending[] {
  const spend = new Map<string, number>();
  for (const { category, amountCents } of rows) {
    if (category === 'income') continue;
    spend.set(category, (spend.get(category) ?? 0) - amountCents);
  }

  const total = [...spend.values()].reduce((sum, cents) => sum + cents, 0);
  if (total <= 0) return [];

  return [...spend.entries()]
    .filter(([, spendingCents]) => spendingCents > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([category, spendingCents]) => ({
      category,
      spendingCents,
      percent: Math.round((spendingCents / total) * 1000) / 10,
    }));
}

// The first of the breakdown. Null when there is no spending.
export function largestCategory(rows: CategorizedAmount[]): CategorySpending | null {
  return categoryBreakdown(rows)[0] ?? null;
}
