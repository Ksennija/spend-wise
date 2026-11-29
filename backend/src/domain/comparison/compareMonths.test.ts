import {
  compareTotals,
  comparisonWindows,
  isValidMonth,
  monthBounds,
  previousMonth,
  summarize,
} from './compareMonths.js';

describe('summarize', () => {
  it('sums money out as spending and money in as income', () => {
    expect(summarize([-1000, 30000, -250, 500])).toEqual({
      spendingCents: 1250,
      incomeCents: 30500,
      netCents: 29250,
    });
  });

  it('subtracts refunds from spending instead of adding them to income (Test Case 1)', () => {
    // Salary 3000.00 and a purchase of 50.00, plus a refund of 15.00 passed on its own.
    expect(summarize([300000, -5000], [1500])).toEqual({
      spendingCents: 3500,
      incomeCents: 300000,
      netCents: 296500,
    });
  });

  it('returns zeros for no transactions', () => {
    expect(summarize([])).toEqual({ spendingCents: 0, incomeCents: 0, netCents: 0 });
  });

  it('reports a negative net when spending exceeds income', () => {
    expect(summarize([-5000, 1000]).netCents).toBe(-4000);
  });
});

describe('compareTotals', () => {
  const previous = { spendingCents: 2000, incomeCents: 30000, netCents: 28000 };

  it('reports the change in cents and in percent rounded to one decimal', () => {
    const current = { spendingCents: 4600, incomeCents: 30300, netCents: 25700 };

    expect(compareTotals(current, previous)).toEqual({
      spendingCents: 2600,
      incomeCents: 300,
      netCents: -2300,
      spendingPercent: 130,
      incomePercent: 1,
    });
  });

  it('reports a decrease as a negative change', () => {
    const current = { spendingCents: 1000, incomeCents: 30000, netCents: 29000 };

    const change = compareTotals(current, previous);

    expect(change.spendingCents).toBe(-1000);
    expect(change.spendingPercent).toBe(-50);
  });

  it('has no percentage when the previous month was zero', () => {
    const zero = { spendingCents: 0, incomeCents: 0, netCents: 0 };

    const change = compareTotals(previous, zero);

    expect(change.spendingPercent).toBeNull();
    expect(change.incomePercent).toBeNull();
    expect(change.spendingCents).toBe(2000);
  });

  describe('when the previous value was below zero (refunds higher than purchases)', () => {
    const refundedMonth = { spendingCents: -100, incomeCents: 30000, netCents: 30100 };

    it('has no percentage, instead of one with the wrong sign', () => {
      // Spending went from -1.00 to 2.00: it rose, so it must not be reported as -300%.
      const current = { spendingCents: 200, incomeCents: 30000, netCents: 29800 };

      const change = compareTotals(current, refundedMonth);

      expect(change.spendingPercent).toBeNull();
    });

    it('still reports the change in cents', () => {
      const current = { spendingCents: 200, incomeCents: 30000, netCents: 29800 };

      const change = compareTotals(current, refundedMonth);

      expect(change.spendingCents).toBe(300);
      expect(change.netCents).toBe(-300);
    });

    it('does not affect the percentage of a value that was above zero', () => {
      const current = { spendingCents: 200, incomeCents: 33000, netCents: 32800 };

      const change = compareTotals(current, refundedMonth);

      expect(change.incomePercent).toBe(10);
    });
  });
});

describe('month helpers', () => {
  it('finds the previous month, across a year boundary too', () => {
    expect(previousMonth('2026-08')).toBe('2026-07');
    expect(previousMonth('2026-01')).toBe('2025-12');
  });

  it('gives an inclusive start and exclusive end, across a year boundary too', () => {
    expect(monthBounds('2026-08')).toEqual({ start: '2026-08-01', end: '2026-09-01' });
    expect(monthBounds('2026-12')).toEqual({ start: '2026-12-01', end: '2027-01-01' });
  });

  it('accepts only YYYY-MM with a real month', () => {
    expect(isValidMonth('2026-08')).toBe(true);
    expect(isValidMonth('2026-13')).toBe(false);
    expect(isValidMonth('2026-00')).toBe(false);
    expect(isValidMonth('2026-8')).toBe(false);
    expect(isValidMonth('08-2026')).toBe(false);
  });
});

describe('comparisonWindows', () => {
  it('compares day 1 up to the latest transaction day with the same days last month (Test Case 12)', () => {
    expect(comparisonWindows('2026-09-10')).toEqual({
      current: { start: '2026-09-01', end: '2026-09-11' },
      previous: { start: '2026-08-01', end: '2026-08-11' },
    });
  });

  it('cuts the previous window to the end of a shorter month (Test Case 13)', () => {
    expect(comparisonWindows('2027-03-31')).toEqual({
      current: { start: '2027-03-01', end: '2027-04-01' },
      previous: { start: '2027-02-01', end: '2027-03-01' },
    });
  });

  it('keeps the 29th of February in a leap year', () => {
    expect(comparisonWindows('2028-03-29')).toEqual({
      current: { start: '2028-03-01', end: '2028-03-30' },
      previous: { start: '2028-02-01', end: '2028-03-01' },
    });
    expect(comparisonWindows('2028-03-28')).toEqual({
      current: { start: '2028-03-01', end: '2028-03-29' },
      previous: { start: '2028-02-01', end: '2028-02-29' },
    });
  });

  it('crosses a year boundary', () => {
    expect(comparisonWindows('2027-01-10')).toEqual({
      current: { start: '2027-01-01', end: '2027-01-11' },
      previous: { start: '2026-12-01', end: '2026-12-11' },
    });
  });
});
