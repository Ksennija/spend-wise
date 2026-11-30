import { categoryBreakdown, largestCategory } from './largestCategory.js';

describe('largestCategory', () => {
  it('returns the category with the most spending and its share of all spending', () => {
    expect(
      largestCategory([
        { category: 'income', amountCents: 300000 },
        { category: 'housing', amountCents: -85000 },
        { category: 'groceries', amountCents: -30000 },
        { category: 'groceries', amountCents: -1000 },
        { category: 'other', amountCents: -2500 },
      ]),
    ).toEqual({ category: 'housing', spendingCents: 85000, percent: 71.7 });
  });

  it('does not count income as spending', () => {
    expect(
      largestCategory([
        { category: 'income', amountCents: 500000 },
        { category: 'groceries', amountCents: -1000 },
      ]),
    ).toEqual({ category: 'groceries', spendingCents: 1000, percent: 100 });
  });

  it('lets a refund give spending back to its own category', () => {
    expect(
      largestCategory([
        { category: 'shopping', amountCents: -9000 },
        { category: 'shopping', amountCents: 5000 },
        { category: 'groceries', amountCents: -6000 },
      ]),
    ).toEqual({ category: 'groceries', spendingCents: 6000, percent: 60 });
  });

  it('gives a tie to the category that comes first alphabetically', () => {
    expect(
      largestCategory([
        { category: 'transport', amountCents: -2000 },
        { category: 'health', amountCents: -2000 },
      ]),
    ).toEqual({ category: 'health', spendingCents: 2000, percent: 50 });
  });

  it('is null when there is no spending', () => {
    expect(largestCategory([])).toBeNull();
    expect(largestCategory([{ category: 'income', amountCents: 1000 }])).toBeNull();
    expect(largestCategory([{ category: 'shopping', amountCents: 500 }])).toBeNull();
  });
});

describe('categoryBreakdown', () => {
  it('lists every category with spending, largest first, with its share', () => {
    expect(
      categoryBreakdown([
        { category: 'income', amountCents: 300000 },
        { category: 'groceries', amountCents: -2000 },
        { category: 'housing', amountCents: -6000 },
        { category: 'shopping', amountCents: -2000 },
        { category: 'fees', amountCents: -500 },
        { category: 'fees', amountCents: 500 },
      ]),
    ).toEqual([
      { category: 'housing', spendingCents: 6000, percent: 60 },
      { category: 'groceries', spendingCents: 2000, percent: 20 },
      { category: 'shopping', spendingCents: 2000, percent: 20 },
    ]);
  });

  it('is empty when there is no spending', () => {
    expect(categoryBreakdown([])).toEqual([]);
    expect(categoryBreakdown([{ category: 'shopping', amountCents: 500 }])).toEqual([]);
  });
});
