# Title

User can see their income, spending and savings for each month of a year, and how the year compares with the year before

## Context

The History page (see `frontend/design/history.html`) shows one year: totals with the change against the previous year, a chart of income and spending per month, the savings rate and a monthly table. `GET /api/comparison` and `GET /api/monthly-spending` know only one or two months, so the year has its own endpoint. Conversion and the spending rule are the ones of `monthComparisonSpec.md`.

## Behaviour: `GET /api/yearly-history`

Requires a logged-in user.

| Query parameter | Meaning                                          | Default                                                                                                |
| --------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `year`          | Four digits, the year to show                    | The year of the user's most recent transaction, or the current year (UTC) when the user has none       |
| `currency`      | Three-letter code to report in, case-insensitive | The most common currency among the user's transactions in the year and the year before, else `EUR`    |

Errors: 401 `unauthenticated`, 400 `invalid-year` (not four digits), 400 `invalid-currency`, 502 `rates-unavailable`, 500 `server-error`. Success is 200 with code `yearly-history`:

```json
{
  "code": "yearly-history",
  "year": 2026,
  "years": [2026, 2025],
  "currency": "EUR",
  "months": [
    { "month": "2026-01", "incomeCents": 360000, "spendingCents": 248000, "netCents": 112000 },
    { "month": "2026-02", "incomeCents": 0, "spendingCents": 0, "netCents": 0 }
  ],
  "totals": { "incomeCents": 4280000, "spendingCents": 2914000, "netCents": 1366000 },
  "previousTotals": { "incomeCents": 3950000, "spendingCents": 2824000, "netCents": 1126000 },
  "change": { "incomePercent": 8.4, "spendingPercent": 3.2 },
  "savingsRatePercent": 32,
  "bestMonth": { "month": "2026-09", "savingsRatePercent": 41 },
  "ratesApproximate": false,
  "unconvertedCount": 0
}
```

`months` always has twelve entries, January first, with 0 for a month without transactions. `years` lists the years in which the user has transactions, newest first, so the page can fill its year dropdown; it is empty when the user has none. `ratesApproximate` and `unconvertedCount` are about the transactions of the year and the year before.

## Calculation

- A month's spending is money out minus refunds, and its income is money in that is not a refund, as in `monthComparisonSpec.md`. `netCents` is income minus spending
- `totals` is the sum of the twelve months, `previousTotals` the same for the year before
- `change.incomePercent` and `change.spendingPercent` are the change of `totals` against `previousTotals`, in percent to one decimal. They are `null` when the year before has none (zero or less) to compare with, as in `monthComparisonSpec.md`
- `savingsRatePercent` is `netCents / incomeCents` of `totals`, rounded to a whole percent. It is `null` when the year has no income. It is negative when spending is higher than income
- `bestMonth` is the month with the highest savings rate among the months that have income, with that rate. When two months tie, the earlier month wins. It is `null` when no month has income
- Each transaction is converted with the rate of its own day, so the totals are the same as in `GET /api/comparison` for the same month and currency
- Only the user's own transactions are counted

## Acceptance criteria

- With transactions in some months, each month has its exact income, spending and net, and the others have 0
- Transactions on 1 January and on 31 December are included, the day before and the day after are not
- The year before is used only for `previousTotals` and `change`; its months are not returned
- Each month's `spendingCents` equals `current.spendingCents` of `GET /api/comparison` for the same month and currency
- A refund lowers spending and is not income
- A year without transactions gives twelve zero months, zero totals, `null` percents, `null` rate and `null` best month
- Without `year`, the year of the latest transaction is used, and an explicit year is used even when newer transactions exist
- Not logged in returns 401, a malformed year or currency returns 400 with its code
- Another user's transactions never appear

## Out of scope

- A range other than one calendar year
- A savings target. The target rate on the page is a fixed value of the frontend, not stored or sent
- Per-category figures
- Opening a month's transactions from the table (the Transactions page has no month in its URL yet)

## Dependencies

- Monthly comparison (done), monthly spending (done), currency conversion (done), login (done)
