# Title

User can see how much they spent in each of the last six months

## Context

The monthly chart on the Insights page (see `frontend/design/insights.html`) shows one column per month. `GET /api/comparison` only knows two months and its counters (`unconvertedCount`, `ratesApproximate`) are about those two, so the six months have their own endpoint. Conversion and the spending rule are the ones of `monthComparisonSpec.md`.

## Behaviour: `GET /api/monthly-spending`

Requires a logged-in user.

| Query parameter | Meaning                                          | Default                                                                                            |
| --------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `month`         | `YYYY-MM`, the last month of the six             | The month of the user's most recent transaction, or the current month (UTC) when the user has none |
| `currency`      | Three-letter code to report in, case-insensitive | The most common currency among the user's transactions in the six months, else `EUR`              |

Errors are the same as `GET /api/comparison`: 401 `unauthenticated`, 400 `invalid-month`, 400 `invalid-currency`, 502 `rates-unavailable`, 500 `server-error`. Success is 200 with code `monthly-spending`:

```json
{
  "code": "monthly-spending",
  "month": "2026-08",
  "currency": "EUR",
  "months": [
    { "month": "2026-03", "spendingCents": 1000 },
    { "month": "2026-04", "spendingCents": 0 },
    { "month": "2026-05", "spendingCents": 1500 },
    { "month": "2026-06", "spendingCents": 0 },
    { "month": "2026-07", "spendingCents": 0 },
    { "month": "2026-08", "spendingCents": 700 }
  ],
  "ratesApproximate": false,
  "unconvertedCount": 0
}
```

`months` has six entries, oldest first, the last one being `month`. `ratesApproximate` and `unconvertedCount` are about the transactions of those six months.

## Calculation

- A month's spending is money out minus refunds, as in `monthComparisonSpec.md`. Income is not spending. It is negative when the refunds of a month are higher than its purchases, and the chart draws no column for it
- A month without transactions has spending 0
- Each transaction is converted with the rate of its own day, so the totals of a month are the same as in `GET /api/comparison`
- Only the user's own transactions are counted

## Acceptance criteria

- With transactions in some of the six months, each month has its exact spending, and the others have 0
- Transactions on the first day of the first month and the last day of the last month are included, the day before and the day after are not
- The last entry of `months` equals the `spendingCents` of `current` in `GET /api/comparison` for the same month and currency
- Not logged in returns 401, a malformed month or currency returns 400 with its code
- Another user's transactions never appear

## Out of scope

- A different number of months, or a range chosen by the user
- Income or net per month
- Charts for any other period

## Dependencies

- Monthly comparison (done), currency conversion (done), login (done)
