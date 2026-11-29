import type { Transaction } from "../api/transactions";

export type TransactionTotals = {
  inCents: number; // money in: the sum of the amounts above zero
  outCents: number; // money out: the sum of the amounts below zero, as a positive number
  netCents: number; // money in minus money out
  inCount: number; // how many transactions are money in
  outCount: number; // how many transactions are money out
  unconvertedCount: number; // transactions left out because they have no converted amount
};

// The totals of the given transactions, from their amounts in one currency. Money in and out are
// told apart by the sign, like the Income and Expenses tabs, and a transaction of zero counts as
// neither. Only whole cents are added, so there is no rounding. A transaction without a converted
// amount (its currency cannot be converted) is left out and counted, so the others still add up.
export function totalTransactions(
  transactions: Pick<Transaction, "convertedAmountCents">[]
): TransactionTotals {
  let inCents = 0;
  let outCents = 0;
  let inCount = 0;
  let outCount = 0;
  let unconvertedCount = 0;

  for (const { convertedAmountCents } of transactions) {
    if (typeof convertedAmountCents !== "number") {
      unconvertedCount += 1;
      continue;
    }
    if (convertedAmountCents > 0) {
      inCents += convertedAmountCents;
      inCount += 1;
    } else if (convertedAmountCents < 0) {
      outCents -= convertedAmountCents;
      outCount += 1;
    }
  }

  return {
    inCents,
    outCents,
    netCents: inCents - outCents,
    inCount,
    outCount,
    unconvertedCount,
  };
}
