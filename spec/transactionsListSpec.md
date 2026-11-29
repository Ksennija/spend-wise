# Title

User can see imported transactions

## Context

After importing a bank CSV (`csvImportSpec.md`) the user can see monthly totals (`transactionsOverviewSpec.md`) but not the transactions behind them. The Transactions page (`/transactions`) is a placeholder, and no endpoint returns transactions: the backend has register, login, logout, me, import and comparison only. This feature lists the user's transactions for one month, so they can check the import worked and see where their money went. Automatic categories and the category filter are the next two tickets and build on this list. The page is shown to logged-in users only.

## Scope

- A list of the user's transactions for one month, in a card. Each row shows the counterparty, the category and the date, and the amount (the same rows as the recent transactions on the Overview)
- The page opens on the latest month that has transactions. The user can move to the previous and next month
- Loading, error and empty states
- A new endpoint `GET /api/transactions` that returns the signed-in user's transactions for a month
- A refactor first: the month navigation moves out of `OverviewPage` into shared code (see Shared month navigation)

## User flow

1. A signed-in user opens Transactions from the nav bar
2. The page shows "Loading…", then the latest month that has transactions (for the sample file: September 2026)
3. The user reads the list, newest first. Previous month shows August 2026. Next month returns to September
4. Next month is disabled on the latest month. Previous month is not limited (as on the Overview), so an empty earlier month shows the empty-month message
5. A user with no transactions sees a pointer to the import on the Overview page

## Behaviour

- Each row shows the **counterparty**, a second line with the category and the date ("Groceries · 02.09.2026"), and the **amount**. Rows are sorted newest first. The details text of a transaction is not shown
- The **date** in the second line is shown as `DD.MM.YYYY`, the same as in the CSV (`01.08.2026`). It is built from the ISO date string by splitting it, so no time zone can shift the day
- **Amount** is shown with its sign (money out has a minus, money in a plus and is green) and the row's own currency, formatted like the Overview, e.g. "-€54.37" and "+€3,200.00". A row always shows the original amount, never the converted one (see Converted amounts)
- A **count** at the top right of the card: "24 transactions" when the whole month is shown, "3 of 24 transactions" when the search, the checked categories or the tab narrow the list ("1 transaction" for one). It is announced politely when it changes. It is not shown while loading, for a month without transactions, or when the user has no transactions at all
- **Tabs** All, Income and Expenses (a group named "Transaction type", the selected tab is announced as pressed). Income is money in (amount above zero), Expenses is money out (below zero). A transaction of zero shows only under All. The tab works together with the search and the category filter, is kept when the month changes and after Retry, and sends no request
- The heading names the month, e.g. "September 2026"
- Month navigation: "Previous month" and "Next month" buttons. "Next month" is disabled on the latest month with transactions (the month the page opened on). "Previous month" is not limited
- CSV text (counterparty, details) is rendered as text only, never as HTML
- Money is formatted for display only. No money arithmetic in the browser
- The page is part of the authenticated area. A logged-out user is redirected to sign in

## States

| State                                       | What the user sees                                                                                                    |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Loading                                     | A status message "Loading…"                                                                                           |
| User has no transactions at all             | "No transactions yet. Import a CSV file on the Overview page." with a link to `/overview`. No list, no month buttons |
| Month with no transactions but others exist | "No transactions in September 2026." The month buttons stay                                                           |
| Any error                                   | An alert with an error message and a Retry button                                                                     |
| Moving to another month fails               | The error and a Retry button replace the list, as on the Overview. Retry asks for the month again                    |

## Shared month navigation

`OverviewPage.tsx` owns the month logic today: the latest month, Previous/Next, the latest-request guard and the loading/error states. It is extracted first so both pages behave the same. The Overview tests must pass unchanged after the extraction.

- `frontend/src/lib/months.ts` (new): `formatMonth`, `formatMonthName`, `nextMonth`, moved out of `OverviewPage.tsx`
- `frontend/src/hooks/useMonthNavigation.ts` (new): takes `fetchMonth(month?)` returning `{ ok: true, data } | { ok: false, code, message }`, where data has a `month`. It owns the `loading | ready | error` view (the previous data stays on screen while loading), `requested`, `latestMonth` (set by the request without a month), the latest-request guard, `load(month?)` and the first request on mount. Each page decides its own "empty" rule
- `frontend/src/components/MonthNav.tsx` (new): the Previous/Next buttons. `busy` disables both. Next is disabled when the month equals `latestMonth`. The month heading stays in each page (the Overview adds the currency)
- `frontend/src/pages/OverviewPage.tsx`: switched to the hook, the helpers and `MonthNav`. No visible change

## Frontend changes

- `frontend/src/api/transactions.ts` (new), modelled on `api/comparison.ts`: `getTransactions(month?)`. It validates the body and returns a generic server error for a malformed body or a failed request
- `frontend/src/pages/TransactionsPage.tsx` (new): a "Transactions" heading, `MonthNav` and the list of transactions (`TransactionList`). It replaces the Transactions placeholder in `frontend/src/App.tsx` (`PRIVATE_PLACEHOLDERS`)

## Backend change

`GET /api/transactions?month=YYYY-MM` (new), behind `requireAuth`.

- `month` is optional. Without it the endpoint uses the month of the user's most recent transaction. If the user has none it uses the current month with an empty list (same rule as `GET /api/comparison`)
- 200 response:

  ```json
  {
    "code": "transactions",
    "month": "2026-09",
    "currency": "EUR",
    "ratesAvailable": true,
    "ratesApproximate": false,
    "transactions": [
      {
        "id": "…",
        "date": "2026-09-30",
        "counterparty": "Bank",
        "details": "Account fee",
        "amountCents": -490,
        "currency": "EUR",
        "convertedAmountCents": -490
      }
    ]
  }
  ```

- `amountCents` and `currency` are the stored ones, in the original currency. `convertedAmountCents` is the same amount in the response `currency` (see Converted amounts)
- Order: date descending, then `createdAt` descending, then `id`. Rows from one import share a timestamp, so the order of transactions on the same day is stable but not meaningful
- Files:
  - `backend/src/db/transactionRepository.ts`: new `findTransactionsInRange(userId, startDate, endDate)`, with the same [start, end) bounds as `findTransactionAmounts`. Reuse `findLatestTransactionDate`
  - `backend/src/services/transactionsService.ts` (new): resolves the month (the same rule as `resolveMonth` in `monthlyComparisonService.ts`, which moves to a shared place instead of being copied) and uses `monthBounds` from `domain/comparison/compareMonths.ts`
  - `backend/src/routes/transactions.ts` (new), modelled on `routes/comparison.ts`, registered in `app.ts`
- Data changes: none. No schema change and no migration. `Transaction` already has `date`, `amountCents`, `currency`, `counterparty` and `details`, and an index on `[userId, date]`

## Converted amounts

`GET /api/transactions` also returns every amount converted into one currency, so a page can add up what it shows (the summary cards, a later ticket).

- `currency` is optional in the query, three letters, case-insensitive (`?currency=usd`). Without it the server uses the most common currency of the month, and EUR for a month without transactions. The response `currency` is the one that was used
- `convertedAmountCents` is the signed amount in that currency, converted with the rate of the transaction's own day, rounded to whole cents. A transaction already in that currency is returned unchanged and needs no rate
- `ratesApproximate` is true when a day used an older cached rate because the rate service had none (the same rule as the monthly comparison)
- **A rate outage does not hide the list.** When the rate service cannot answer, the answer is still 200 with the complete list, `ratesAvailable` is false and every `convertedAmountCents` is `null`. The page can then show the list and leave out the totals
- A currency the rate service does not know is a mistake of the caller: 400 `invalid-currency`
- The conversion is shared with the monthly comparison and the category changes (`backend/src/services/convertRows.ts`), so all three use the same rates and rounding
- Amounts are added by their sign (money in above zero, money out below), as the Income and Expenses tabs split them. A refund is therefore money in here, where the Overview treats it as spending given back. The totals of this page can differ from the Overview's income and spending when there are refunds

## Error cases

| Case                                             | Result                                                           |
| ------------------------------------------------ | ---------------------------------------------------------------- |
| No session                                       | 401 `unauthenticated` (`requireAuth`)                            |
| `month` malformed (`abc`, `2026-13`, `2026-8`)   | 400 `invalid-month`, "Month must look like 2026-08"              |
| `month` given more than once                     | 400 `invalid-month`                                              |
| `currency` malformed (`EURO`, `E1`) or given more than once | 400 `invalid-currency`, "Currency must be a three-letter code" |
| `currency` the rate service does not know        | 400 `invalid-currency`                                           |
| Rate service down or without a rate              | Not an error: 200, the complete list, `ratesAvailable: false`, `convertedAmountCents: null` |
| Database or unexpected error                     | 500 `server-error`, "Something went wrong", logged on the server |
| Network failure or malformed body in the browser | A generic error message and Retry                                |

## Acceptance criteria

- A signed-in user with imported transactions sees a list with the counterparty, the category and date, and the amount of each transaction for the latest month that has transactions
- Rows are sorted newest first
- Amounts show their sign (money out with a minus, money in with a plus) and their original currency
- The count follows the visible rows ("24 transactions", "3 of 24 transactions")
- The Income and Expenses tabs split by the sign of the amount, and the selected tab stays after Previous month, Next month and Retry
- Dates are shown as `DD.MM.YYYY`
- The user can move to the previous and next month and the list updates. "Next month" is disabled on the latest month with transactions
- With no transactions at all the user sees "No transactions yet. Import a CSV file on the Overview page." and no list
- A month without transactions shows "No transactions in <Month Year>."
- While loading the user sees "Loading…". When the request fails the user sees an error message and a Retry button
- A user sees only their own transactions
- A signed-out request to the endpoint returns 401 and an invalid month returns 400
- After importing `spec/samples/bank-export-sample.csv`, September 2026 shows 18 transactions and August 2026 shows 18
- The Overview works exactly as before

## Tests

Backend (`backend/src/transactions.test.ts`, supertest with the real test database and the helpers of `comparison.test.ts`: `loggedInAgent`, `prisma.transaction.createMany`, cleanup by deleting the users):

- returns the month's transactions, newest first, with all fields
- includes the first and last day of the month and excludes the days before and after
- keeps each original amount and currency next to the converted amount, and converts into the currency from the query, picks the most common currency itself, rejects a malformed or unknown currency, and returns the list without converted amounts when the rate service is down
- without `month`: the month of the latest transaction. With no transactions: the current month and an empty list. An explicit month wins over newer data
- never includes another user's transactions
- 400 `invalid-month` for a malformed and for a repeated `month`. 401 without a session
- a repository test next to `transactionRepository.test.ts` for range bounds, ordering and user scope

Frontend (fetch mocked by URL, as in `OverviewPage.test.tsx`):

- `lib/months.test.ts`: `formatMonth("2026-09")` is "September 2026" and `nextMonth("2026-12")` is "2027-01"
- `useMonthNavigation`, tested through the pages: loading then ready, keeps the previous data while loading, ignores an outdated response, error and retry
- `TransactionsPage.test.tsx`: rows and order, signed amounts and currencies, the count, the tabs, `DD.MM.YYYY` dates, the no-transactions message with its link, the empty-month message, Previous/Next with the disabled Next on the latest month, a year boundary, error with Retry, a failure while moving shows the error and Retry instead of the list
- `App.test.tsx`: `/transactions` shows the page (replaces the placeholder heading test) and a signed-out `/transactions` still redirects to sign in
- `OverviewPage.test.tsx` and the Overview cases in `App.test.tsx` pass unchanged after the refactor

## Assumptions

- One month can be returned in full (hundreds of rows). No pagination
- Amounts follow the Overview formatting (en-US). Dates use the CSV format `DD.MM.YYYY`. Both can be changed in one place
- The order of transactions on the same day is not meaningful, only stable
- The latest month is derived from the user's most recent transaction, as on the Overview
- The list rows show original amounts, so a rate outage cannot break the list. Only the converted amounts depend on the rate service
- `id` is returned for list keys only

## Out of scope

- Categories and the category filter (the next two tickets)
- Pagination, search and sorting controls
- Editing, deleting or recategorizing transactions
- Showing converted amounts or totals in the list rows. The response carries the converted amounts for the summary cards (a later ticket)
- Keeping the selected month when moving between Overview and Transactions
- Showing which months have data (Previous month is not limited)
- Keeping the CSV row order for transactions on the same day (needs a new column; a later ticket)

## Dependencies

- User can get banking transactions: CSV import (done)
- Login (done)
- `/transactions` route and nav bar (done)

## Decisions beyond the ticket

These are not in the original ticket:

- The month navigation is extracted into shared code before the page is built, so the Overview and Transactions behave the same
- Dates use the CSV format `DD.MM.YYYY`
- The order of transactions on the same day is left for a later ticket

## Build order

One commit each, with `pnpm test` green after every step:

1. Month helpers (`lib/months.ts`)
2. `useMonthNavigation`
3. `MonthNav`
4. Repository function
5. Service and route
6. API client
7. `TransactionsPage` and the `App.tsx` wiring
