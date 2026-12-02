import { buildYearlyHistory, monthsOfYear } from './yearlyHistory.js';

const row = (month: string, amountCents: number, isRefund = false) => ({
  month,
  amountCents,
  isRefund,
});

describe('monthsOfYear', () => {
  it('lists the twelve months, January first', () => {
    const months = monthsOfYear(2026);
    expect(months).toHaveLength(12);
    expect(months[0]).toBe('2026-01');
    expect(months[11]).toBe('2026-12');
  });
});

describe('buildYearlyHistory', () => {
  it('gives each month its income, spending and net, and zeros to the empty ones', () => {
    const result = buildYearlyHistory([row('2026-01', 100000), row('2026-01', -40000), row('2026-03', -5000)], 2026);

    expect(result.months).toHaveLength(12);
    expect(result.months[0]).toEqual({
      month: '2026-01',
      incomeCents: 100000,
      spendingCents: 40000,
      netCents: 60000,
    });
    expect(result.months[1]).toEqual({
      month: '2026-02',
      incomeCents: 0,
      spendingCents: 0,
      netCents: 0,
    });
    expect(result.months[2]).toEqual({
      month: '2026-03',
      incomeCents: 0,
      spendingCents: 5000,
      netCents: -5000,
    });
  });

  it('takes a refund off the spending and does not count it as income', () => {
    const result = buildYearlyHistory([row('2026-02', -10000), row('2026-02', 3000, true)], 2026);

    expect(result.months[1]).toEqual({
      month: '2026-02',
      incomeCents: 0,
      spendingCents: 7000,
      netCents: -7000,
    });
  });

  it('sums the year, and the year before for the comparison only', () => {
    const result = buildYearlyHistory(
      [
        row('2025-12', 80000),
        row('2025-12', -40000),
        row('2026-01', 100000),
        row('2026-06', -50000),
        row('2027-01', -9999), // another year
      ],
      2026,
    );

    expect(result.totals).toEqual({
      incomeCents: 100000,
      spendingCents: 50000,
      netCents: 50000,
    });
    expect(result.previousTotals).toEqual({
      incomeCents: 80000,
      spendingCents: 40000,
      netCents: 40000,
    });
    expect(result.change).toEqual({ incomePercent: 25, spendingPercent: 25 });
    expect(result.months.every((m) => m.month.startsWith('2026-'))).toBe(true);
  });

  it('has no percent change when the year before has nothing to compare with', () => {
    const result = buildYearlyHistory([row('2026-01', 100000), row('2026-02', -20000)], 2026);

    expect(result.change).toEqual({
      incomePercent: null,
      spendingPercent: null,
    });
  });

  it('works out the savings rate of the year as a whole percent', () => {
    const result = buildYearlyHistory([row('2026-01', 300000), row('2026-02', -200000)], 2026);

    expect(result.savingsRatePercent).toBe(33); // 100000 / 300000
  });

  it('gives a negative rate when the spending is higher than the income', () => {
    const result = buildYearlyHistory([row('2026-01', 100000), row('2026-02', -150000)], 2026);

    expect(result.savingsRatePercent).toBe(-50);
  });

  it('has no rate and no best month when there is no income', () => {
    const result = buildYearlyHistory([row('2026-02', -20000)], 2026);

    expect(result.savingsRatePercent).toBeNull();
    expect(result.bestMonth).toBeNull();
  });

  it('gives a year without transactions twelve zero months and no figures', () => {
    const result = buildYearlyHistory([], 2026);

    expect(result.months).toHaveLength(12);
    expect(result.totals).toEqual({
      incomeCents: 0,
      spendingCents: 0,
      netCents: 0,
    });
    expect(result.change).toEqual({
      incomePercent: null,
      spendingPercent: null,
    });
    expect(result.savingsRatePercent).toBeNull();
    expect(result.bestMonth).toBeNull();
  });

  it('picks as best month the highest rate among months with income, not the highest net', () => {
    const result = buildYearlyHistory(
      [
        row('2026-01', 400000),
        row('2026-01', -300000), // net 100000, rate 25%
        row('2026-02', 100000),
        row('2026-02', -50000), // net 50000, rate 50%
        row('2026-03', -90000), // no income: never the best
      ],
      2026,
    );

    expect(result.bestMonth).toEqual({
      month: '2026-02',
      savingsRatePercent: 50,
    });
  });

  it('gives a tie to the earlier month', () => {
    const result = buildYearlyHistory(
      [row('2026-04', 1000), row('2026-04', -500), row('2026-09', 2000), row('2026-09', -1000)],
      2026,
    );

    expect(result.bestMonth).toEqual({
      month: '2026-04',
      savingsRatePercent: 50,
    });
  });
});
