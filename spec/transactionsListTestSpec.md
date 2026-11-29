# Test Case 1: Latest month opens first, newest transaction on top

**Preconditions:**

- A registered user is logged in
- The user imported `spec/samples/bank-export-sample.csv`

**Test Data:**

- Sample file: 18 transactions in August 2026 and 18 in September 2026

**Steps:**

1. Click "Transactions" in the nav bar

**Expected Result:**

- A "Loading…" status shows first, then the table
- The page shows September 2026 with 18 rows
- The first row is 30.09.2026, Bank, Account fee, -€4.90
- "Next month" is disabled

**Priority:** High
**Type:** Positive / Functional

---

# Test Case 2: Previous month shows August

**Preconditions:**

- Same as Test Case 1
- The Transactions page shows September 2026

**Test Data:**

- None

**Steps:**

1. Click "Previous month"

**Expected Result:**

- The page shows August 2026 with 18 rows
- The first row is 29.08.2026, Pharmacy Apotheke, Card payment, -€14.25
- "Next month" is enabled

**Priority:** High
**Type:** Positive / Functional

---

# Test Case 3: Next month returns to the latest month

**Preconditions:**

- Same as Test Case 1
- The page shows August 2026 (after Test Case 2)

**Test Data:**

- None

**Steps:**

1. Click "Next month"

**Expected Result:**

- The page shows September 2026 again with 18 rows
- "Next month" is disabled again

**Priority:** High
**Type:** Positive / Functional

---

# Test Case 4: Columns, date format and sort order

**Preconditions:**

- Same as Test Case 1

**Test Data:**

- None

**Steps:**

1. Open the Transactions page
2. Read the column headings and the date of every row

**Expected Result:**

- The columns are Date, Counterparty, Details and Amount, in this order
- Dates look like `DD.MM.YYYY` (e.g. `30.09.2026`), as in the CSV
- Dates never increase going down the table (newest first)
- The order of rows with the same date is not checked

**Priority:** High
**Type:** Positive / Functional

---

# Test Case 5: Amounts show sign and original currency

**Preconditions:**

- Same as Test Case 1

**Test Data:**

- Income row: 01.09.2026, Acme GmbH, Salary September, 3200,00 EUR
- Spending row: 02.09.2026, REWE Markt, Card payment groceries, -72,18 EUR

**Steps:**

1. Open the Transactions page on September 2026
2. Find the two rows

**Expected Result:**

- Salary shows as `€3,200.00` (no minus sign)
- REWE shows as `-€72.18`
- The amounts are not converted

**Priority:** High
**Type:** Positive / Functional

---

# Test Case 6: Transactions in a foreign currency keep their currency

**Preconditions:**

- A registered user is logged in
- The user has one transaction of -10,00 USD and one of -10,00 EUR in the same month

**Test Data:**

- One USD row and one EUR row

**Steps:**

1. Open the Transactions page on that month

**Expected Result:**

- The USD row shows as `-$10.00` and the EUR row as `-€10.00`
- No exchange-rate request is made and no rates error appears

**Priority:** Medium
**Type:** Positive / Functional

---

# Test Case 7: User without transactions sees a pointer to the import

**Preconditions:**

- A registered user is logged in
- The user has no transactions

**Test Data:**

- None

**Steps:**

1. Open the Transactions page

**Expected Result:**

- The page shows "No transactions yet. Import a CSV file on the Overview page."
- The message contains a link to `/overview`
- No table and no month buttons are shown

**Priority:** High
**Type:** Positive / Functional

---

# Test Case 8: Earlier month without transactions shows the empty-month message

**Preconditions:**

- Same as Test Case 1

**Test Data:**

- None

**Steps:**

1. Open the Transactions page
2. Click "Previous month" until July 2026 shows

**Expected Result:**

- The page shows "No transactions in July 2026."
- The month buttons are still shown, and "Next month" is enabled
- The "No transactions yet" message is not shown

**Priority:** Medium
**Type:** Edge case / Functional

---

# Test Case 9: Moving back across a year boundary

**Preconditions:**

- A registered user is logged in
- The user has transactions in January 2027 and December 2026

**Test Data:**

- One transaction in each month

**Steps:**

1. Open the Transactions page (opens on January 2027)
2. Click "Previous month"
3. Click "Next month"

**Expected Result:**

- Step 2 shows December 2026 with its transaction
- Step 3 shows January 2027 again and "Next month" is disabled

**Priority:** Medium
**Type:** Edge case / Functional

---

# Test Case 10: Loading state

**Preconditions:**

- Same as Test Case 1
- The server answers slowly (e.g. delayed in browser dev tools)

**Test Data:**

- None

**Steps:**

1. Open the Transactions page, or click "Previous month"

**Expected Result:**

- "Loading…" shows while waiting
- On a month change the previous month's table stays on screen until the new one arrives
- The month buttons are disabled while loading

**Priority:** Medium
**Type:** Functional

---

# Test Case 11: Failed request shows an error and Retry works

**Preconditions:**

- Same as Test Case 1
- The `/api/transactions` request fails (e.g. the server stops, or the request is blocked)

**Test Data:**

- None

**Steps:**

1. Open the Transactions page
2. Restore the server
3. Click "Retry"

**Expected Result:**

- Step 1 shows an error message (as an alert) and a Retry button, and no table
- Step 3 shows the table for the latest month

**Priority:** High
**Type:** Negative / Functional

---

# Test Case 12: Failure while moving to another month shows the error and Retry

**Preconditions:**

- Same as Test Case 1
- The page shows September 2026

**Test Data:**

- None

**Steps:**

1. Make the next `/api/transactions` request fail
2. Click "Previous month"
3. Restore the server and click "Retry"

**Expected Result:**

- Step 2 replaces the table with an error message (as an alert) and a Retry button, as on the Overview
- Step 3 asks for August 2026 again and shows its table

**Priority:** Medium
**Type:** Negative / Functional

---

# Test Case 13: Text from the CSV is shown as text

**Preconditions:**

- A registered user is logged in
- The user has a transaction whose counterparty is `<b>Evil</b>` and details are `<img src=x onerror=alert(1)>`

**Test Data:**

- Counterparty: `<b>Evil</b>`
- Details: `<img src=x onerror=alert(1)>`

**Steps:**

1. Open the Transactions page on that month

**Expected Result:**

- The row shows the text exactly as typed, with the angle brackets
- No bold text, no image and no alert dialog appear

**Priority:** High
**Type:** Security

---

# Test Case 14: Signed-out user cannot open the page

**Preconditions:**

- User is logged out

**Test Data:**

- None

**Steps:**

1. Open `/transactions` directly in the browser

**Expected Result:**

- The user is redirected to the sign in page
- No transactions are shown

**Priority:** High
**Type:** Negative / Security

---

# Test Case 15: A user sees only their own transactions

**Preconditions:**

- User A imported the sample file
- User B is registered, has one transaction of their own, and is logged in

**Test Data:**

- User B's transaction: 05.09.2026, Shop B, Test, -1,00 EUR

**Steps:**

1. As user B, open the Transactions page

**Expected Result:**

- Only user B's one transaction is shown
- None of user A's transactions appear

**Priority:** High
**Type:** Security

---

# Test Case 16: The Overview still works

**Preconditions:**

- Same as Test Case 1

**Test Data:**

- None

**Steps:**

1. Open the Overview page
2. Use Previous month and Next month

**Expected Result:**

- The Overview shows September 2026 with Income, Spent and Saved as before
- The month buttons behave as before ("Next month" disabled on the latest month)
- Nothing changed visibly after the month navigation was moved into shared code

**Priority:** High
**Type:** Regression

---

# Test Case 17: API rejects a request without a session

**Preconditions:**

- No session cookie

**Test Data:**

- `GET /api/transactions`

**Steps:**

1. Send the request

**Expected Result:**

- Status 401
- Body `{ "code": "unauthenticated", "message": "Not logged in" }`

**Priority:** High
**Type:** Negative / API

---

# Test Case 18: API rejects an invalid month

**Preconditions:**

- A user is logged in

**Test Data:**

- `?month=abc`, `?month=2026-13`, `?month=2026-8`, `?month=2026-08&month=2026-09`

**Steps:**

1. Send `GET /api/transactions` with each query

**Expected Result:**

- Status 400 for each
- Body code `invalid-month` with the message "Month must look like 2026-08"

**Priority:** High
**Type:** Negative / API

---

# Test Case 19: API returns the month's transactions with all fields, newest first

**Preconditions:**

- A user is logged in
- The user has transactions on 2026-07-31, 2026-08-01, 2026-08-15, 2026-08-31 and 2026-09-01

**Test Data:**

- `GET /api/transactions?month=2026-08`

**Steps:**

1. Send the request

**Expected Result:**

- Status 200, `code` is `transactions`, `month` is `2026-08`
- Only the three August transactions are returned: 2026-08-31, 2026-08-15, 2026-08-01, in that order (first and last day included, the days before and after excluded)
- Each item has `id`, `date` (`YYYY-MM-DD`), `counterparty`, `details`, `amountCents`, `currency` and `convertedAmountCents`
- `amountCents` and `currency` are the stored ones, in the original currency
- The response also has `currency`, `ratesAvailable` and `ratesApproximate`

**Priority:** High
**Type:** Positive / API

---

# Test Case 20: API without a month uses the latest transaction's month

**Preconditions:**

- A user is logged in
- The user's latest transaction is on 2026-08-20, and an earlier one is in 2026-07

**Test Data:**

- `GET /api/transactions` (no month)

**Steps:**

1. Send the request

**Expected Result:**

- `month` is `2026-08` and only August transactions are returned

**Priority:** High
**Type:** Positive / API

---

# Test Case 21: API without a month and without transactions

**Preconditions:**

- A user is logged in and has no transactions

**Test Data:**

- `GET /api/transactions`

**Steps:**

1. Send the request

**Expected Result:**

- Status 200
- `month` is the current month and `transactions` is an empty list

**Priority:** Medium
**Type:** Edge case / API

---

# Test Case 22: API with an explicit month ignores newer data

**Preconditions:**

- A user is logged in
- The user has transactions in 2026-07 and 2026-09

**Test Data:**

- `GET /api/transactions?month=2026-07`

**Steps:**

1. Send the request

**Expected Result:**

- `month` is `2026-07` and only the July transactions are returned

**Priority:** Medium
**Type:** Positive / API

---

# Test Case 23: API never returns another user's transactions

**Preconditions:**

- User A and user B each have transactions in 2026-08
- User A is logged in

**Test Data:**

- `GET /api/transactions?month=2026-08`

**Steps:**

1. Send the request as user A

**Expected Result:**

- Only user A's transactions are returned

**Priority:** High
**Type:** Security / API

---

# Test Case 24: API reports a server error

**Preconditions:**

- A user is logged in
- The database call fails (simulated)

**Test Data:**

- `GET /api/transactions`

**Steps:**

1. Send the request

**Expected Result:**

- Status 500
- Body `{ "code": "server-error", "message": "Something went wrong" }`
- The error is logged on the server and its details are not sent to the client

**Priority:** Medium
**Type:** Negative / API

---

# Test Case 25: API converts the amounts into the currency from the query

**Preconditions:**

- A user is logged in
- The user has a USD transaction of -10.00 on 2026-08-10 and an EUR transaction of -2.00 on 2026-08-11
- The rate for 2026-08-10 is 3 EUR for 1 USD (stored, or from the rate service)

**Test Data:**

- `GET /api/transactions?month=2026-08&currency=eur` (lower case on purpose)

**Steps:**

1. Send the request

**Expected Result:**

- Status 200 and `currency` is `EUR`, `ratesAvailable` is true
- The EUR transaction has `convertedAmountCents` -200 and the USD transaction -3000
- Every item keeps its own `amountCents` and `currency`
- The order is newest first, as without a currency

**Priority:** High
**Type:** Positive / API

---

# Test Case 26: API picks the currency itself when none is asked for

**Preconditions:**

- A user is logged in

**Test Data:**

- A month with two EUR transactions and one USD transaction
- A month without transactions

**Steps:**

1. Send `GET /api/transactions?month=<first month>` without `currency`
2. Send `GET /api/transactions?month=<second month>` without `currency`

**Expected Result:**

- The first response has `currency` `EUR`, the most common currency of that month
- The second response has `currency` `EUR`, an empty list, `ratesAvailable` true and `ratesApproximate` false

**Priority:** Medium
**Type:** Positive / API

---

# Test Case 27: API rejects a malformed currency

**Preconditions:**

- A user is logged in

**Test Data:**

- `GET /api/transactions?month=2026-08&currency=EURO`
- `GET /api/transactions?month=2026-08&currency=EUR&currency=USD`

**Steps:**

1. Send each request

**Expected Result:**

- Status 400 and `code` `invalid-currency` for both
- No rate is looked up

**Priority:** Medium
**Type:** Negative / API

---

# Test Case 28: API rejects a currency the rate service does not know

**Preconditions:**

- A user is logged in
- The user has a transaction in a different currency in 2026-08, and the rate service knows that currency
- The rate service answers that the requested currency is not supported (422)

**Test Data:**

- `GET /api/transactions?month=2026-08&currency=ZZZ`

**Steps:**

1. Send the request

**Expected Result:**

- Status 400 and `code` `invalid-currency`
- A rate outage is not mistaken for this: see Test Case 29
- A stored transaction in an unknown currency is not mistaken for this either: see Test Case 39

**Priority:** Medium
**Type:** Negative / API

---

# Test Case 29: A rate outage does not hide the list

**Preconditions:**

- A user is logged in
- The user has an EUR and a USD transaction in 2026-08
- The rate service cannot be reached and no usable rate is stored

**Test Data:**

- `GET /api/transactions?month=2026-08&currency=EUR`

**Steps:**

1. Send the request

**Expected Result:**

- Status 200 (not 502)
- Both transactions are returned, in order, with their own `amountCents` and `currency`
- `ratesAvailable` is false and every `convertedAmountCents` is `null`

**Priority:** High
**Type:** Negative / API

---

# Test Case 30: An older cached rate is reported

**Preconditions:**

- A user is logged in
- The user has a USD transaction on a day the rate service has no rate for
- A rate of the same pair, at most 7 days older, is stored

**Test Data:**

- `GET /api/transactions?month=2026-08&currency=EUR`

**Steps:**

1. Send the request

**Expected Result:**

- Status 200 and `ratesAvailable` is true
- `ratesApproximate` is true
- The transaction's `convertedAmountCents` uses the older rate

**Priority:** Low
**Type:** Edge case / API

---

# Test Case 31: The summary cards add up the month

**Preconditions:**

- A user is logged in
- The latest month has an income of 120.00 and two expenses, 4.90 and 72.18, all in EUR, and the exchange rates are available

**Test Data:**

- None

**Steps:**

1. Open Transactions

**Expected Result:**

- Three cards are shown above the "All transactions" card: Money in "€120.00" (1 transaction), Money out "€77.08" (2 transactions) and Net "+€42.92" ("Money in minus money out")
- Money in and a positive Net are green, Money out is in the normal text colour
- The amounts are in the currency of the response and the rows keep their own amounts

**Priority:** High
**Type:** Positive / UI

---

# Test Case 32: The cards follow the search, the categories and the tab

**Preconditions:**

- Same as Test Case 31

**Test Data:**

- Search "rewe", the category Groceries, and the Expenses tab, one at a time

**Steps:**

1. Click the Expenses tab
2. Back on All, type "rewe" in the search box
3. Clear the search and check the category Groceries

**Expected Result:**

- Expenses: Money in "€0.00" (0 transactions), Money out "€77.08", Net "-€77.08" in red
- Search "rewe": Money out "€72.18" (1 transaction), Money in "€0.00"
- Groceries: Money out adds up only the grocery transactions
- The cards change with the list, with no new request

**Priority:** High
**Type:** Positive / UI

---

# Test Case 33: A search that matches nothing shows zeros

**Preconditions:**

- Same as Test Case 31

**Test Data:**

- Search "zzz"

**Steps:**

1. Type "zzz" in the search box

**Expected Result:**

- The list says that no transactions match
- The cards stay, with "€0.00" and "0 transactions" for Money in and Money out, and "€0.00" without a sign for Net

**Priority:** Medium
**Type:** Edge case / UI

---

# Test Case 34: The cards are not shown when there is nothing to add up

**Preconditions:**

- A user is logged in

**Test Data:**

- A month without transactions, a user without any transactions, a failed request, and a month that is loading

**Steps:**

1. Move to a month without transactions
2. Open Transactions as a user without any transactions
3. Make the request fail
4. Move to another month and look while it loads

**Expected Result:**

- No cards in any of these cases
- Loading shows no cards, and the new month's cards appear when it has arrived
- No note is shown for a month without transactions

**Priority:** Medium
**Type:** Edge case / UI

---

# Test Case 35: The currency dropdown reloads the month and keeps the filters

**Preconditions:**

- Same as Test Case 31
- The user has moved to the previous month and selected the Expenses tab

**Test Data:**

- Currency GBP

**Steps:**

1. Look at the bar above the heading
2. Choose "GBP · British Pound" in the dropdown

**Expected Result:**

- The dropdown is shown on Transactions, with the same choice as on the Overview and Insights
- The request is `GET /api/transactions?month=<that month>&currency=GBP`
- The cards show the amounts in pounds. The month, the search, the categories and the tab stay
- Without a choice the first request has no `currency` and the dropdown shows the server's currency

**Priority:** High
**Type:** Positive / UI

---

# Test Case 36: A saved currency the server rejects is forgotten

**Preconditions:**

- The browser has a saved currency the server rejects with `invalid-currency`

**Test Data:**

- Saved currency: XYZ

**Steps:**

1. Open Transactions

**Expected Result:**

- The page asks for `?currency=XYZ`, gets `invalid-currency`, and asks again without a currency
- No error is shown, the saved currency is removed from the browser, and the dropdown shows the server's currency
- When no currency was chosen, an `invalid-currency` answer is shown as an error and the page does not ask again

**Priority:** Medium
**Type:** Negative / Error handling

---

# Test Case 37: Exchange rates are not available

**Preconditions:**

- A user is logged in with transactions in the latest month
- The answer has `ratesAvailable` false, or has no converted amounts

**Test Data:**

- None

**Steps:**

1. Open Transactions

**Expected Result:**

- All the transactions are listed, with their own amounts
- No cards are shown, and the note "Totals are unavailable right now because exchange rates could not be loaded. Your transactions are all listed below." is shown
- No error and no Retry button are shown
- A month without transactions shows no note

**Priority:** High
**Type:** Negative / UI

---

# Test Case 38: An older exchange rate is reported

**Preconditions:**

- Same as Test Case 31
- The answer has `ratesApproximate` true

**Test Data:**

- None

**Steps:**

1. Open Transactions

**Expected Result:**

- The cards are shown
- The note "Some amounts use an older exchange rate because current rates are unavailable." is shown above them
- When the rates are exact no note is shown

**Priority:** Low
**Type:** Edge case / UI

---

# Test Case 39: A transaction in an unknown currency stays in the list

**Preconditions:**

- A user is logged in
- The user has an EUR transaction of -10.00 and a transaction of -5.00 in the currency `EUX`, which the rate service does not know, both in 2026-08
- The rate service answers 422 for `EUX` and knows EUR

**Test Data:**

- `GET /api/transactions?month=2026-08&currency=EUR`

**Steps:**

1. Send the request

**Expected Result:**

- Status 200, `ratesAvailable` is true and `unconvertedCount` is 1
- Both transactions are listed, newest first, with their own `amountCents` and `currency`
- The EUR transaction has `convertedAmountCents` -1000 and the `EUX` transaction has `null`
- The user's requested currency is not rejected because of the stored one
- With `?currency=ZZZ` (a requested currency the service does not know) the answer is still 400 `invalid-currency`

**Priority:** High
**Type:** Negative / API

---

# Test Case 40: A transaction in a currency that cannot be converted is listed and counted

**Preconditions:**

- A user is logged in
- The latest month has an income of 120.00, an expense of 72.18 and an expense of 4.90, in EUR. The 4.90 transaction is in a currency the rate service does not know, so the answer has `unconvertedCount` 1 and `convertedAmountCents` null for it

**Test Data:**

- None

**Steps:**

1. Open Transactions

**Expected Result:**

- All three transactions are listed, and the 4.90 one shows its own amount, "-€4.90"
- The cards add up the other two: Money in "€120.00", Money out "€72.18" (1 transaction) and Net "+€47.82"
- A note above the cards says "1 transaction in a currency we can't convert is not included."
- With two such transactions the note says "2 transactions in currencies we can't convert are not included."
- Typing "bank" in the search keeps the note and shows the cards for what is shown ("€0.00" and "0 transactions" for Money out)
- When the older-rate note also applies, both notes are shown, the older rate first
- A saved currency is kept: the page does not forget it because of this

**Priority:** High
**Type:** Negative / UI

---

# Test Case 41: No cards when none of the month's transactions can be converted

**Preconditions:**

- A user is logged in
- Every transaction of the latest month is in a currency the rate service does not know, so the answer has `ratesAvailable` true, `unconvertedCount` equal to the number of transactions, and every `convertedAmountCents` null

**Test Data:**

- None

**Steps:**

1. Open Transactions

**Expected Result:**

- The complete list is shown, with each transaction's own amount
- No cards are shown
- The note "3 transactions in currencies we can't convert are not included." is shown (for three transactions)
- The "Totals are unavailable" note and an error are not shown, because the rates were available
- In a rate outage only the "Totals are unavailable" note is shown, never both notes

**Priority:** Medium
**Type:** Edge case / UI

---

# Test Case 42: The rows only, without conversion

**Preconditions:**

- A user is logged in
- The user has an EUR transaction and a USD transaction in 2026-08, and a transaction in a currency the rate service does not know
- The rate service is down, or answers 422 for the unknown currency

**Test Data:**

- `GET /api/transactions?month=2026-08&convert=false`

**Steps:**

1. Send the request

**Expected Result:**

- Status 200, never 400 or 502, and the rate service is not asked at all
- Every transaction is listed, newest first, with its own `amountCents`, `currency` and `category`
- Every `convertedAmountCents` is `null`, `ratesAvailable` is false, `ratesApproximate` is false and `unconvertedCount` is 0
- `convert=true`, or no `convert`, converts as in Test Case 25

**Priority:** High
**Type:** Positive / API

---

# Test Case 43: An invalid convert value is rejected

**Preconditions:**

- A user is logged in

**Test Data:**

- `GET /api/transactions?month=2026-08&convert=yes`, `convert=1`, `convert=FALSE`, an empty `convert=`, and `convert=false&convert=true`

**Steps:**

1. Send each request

**Expected Result:**

- Status 400 and `code` `invalid-convert` with the message "convert must be true or false" for each
- No transaction is read and no rate is looked up

**Priority:** Low
**Type:** Negative / API
