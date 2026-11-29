import { totalTransactions } from "./transactionTotals";

const t = (convertedAmountCents: number | null | undefined) => ({ convertedAmountCents });

describe("totalTransactions", () => {
  it("adds money in and money out separately and takes the difference", () => {
    // The six transactions of frontend/design/transactions.html
    const rows = [t(-4250), t(-480), t(-85000), t(320000), t(-5800), t(-3699)];

    expect(totalTransactions(rows)).toEqual({
      inCents: 320000,
      outCents: 99229,
      netCents: 220771,
      inCount: 1,
      outCount: 5,
      unconvertedCount: 0,
    });
  });

  it("gives money out as a positive number", () => {
    expect(totalTransactions([t(-1000)])?.outCents).toBe(1000);
  });

  it("has a negative net when more went out than came in", () => {
    expect(totalTransactions([t(500), t(-1700)])).toMatchObject({ netCents: -1200 });
  });

  it("counts a transaction of zero as neither money in nor money out", () => {
    expect(totalTransactions([t(0), t(0)])).toEqual({
      inCents: 0,
      outCents: 0,
      netCents: 0,
      inCount: 0,
      outCount: 0,
      unconvertedCount: 0,
    });
  });

  it("gives zeros for no transactions", () => {
    expect(totalTransactions([])).toEqual({
      inCents: 0,
      outCents: 0,
      netCents: 0,
      inCount: 0,
      outCount: 0,
      unconvertedCount: 0,
    });
  });

  it("adds whole cents exactly", () => {
    // 10 + 20 cents, where 0.1 + 0.2 in euros would not be exactly 0.3
    expect(totalTransactions([t(10), t(20)])?.inCents).toBe(30);
  });

  it("adds up the others and counts a transaction that has no converted amount", () => {
    expect(totalTransactions([t(100), t(null), t(-40)])).toEqual({
      inCents: 100,
      outCents: 40,
      netCents: 60,
      inCount: 1,
      outCount: 1,
      unconvertedCount: 1,
    });
  });

  it("counts a missing converted amount the same as a null one", () => {
    expect(totalTransactions([t(100), t(undefined)])).toMatchObject({ inCents: 100, unconvertedCount: 1 });
  });

  it("counts every transaction when none has a converted amount, and the totals are zero", () => {
    expect(totalTransactions([t(null), t(undefined), t(null)])).toEqual({
      inCents: 0,
      outCents: 0,
      netCents: 0,
      inCount: 0,
      outCount: 0,
      unconvertedCount: 3,
    });
  });

  it("does not count a transaction of zero as unconverted", () => {
    expect(totalTransactions([t(0)])).toMatchObject({ unconvertedCount: 0 });
  });
});
