# Title

The system can convert transaction amounts between currencies using cached daily exchange rates

## Context

The CSV import stores each transaction in its own currency and does not convert (see `csvImportSpec.md`). Comparing months or summing spending needs every amount in one currency, so a conversion service is required. Rates come from the free Frankfurter API (`https://api.frankfurter.dev/v2/rates`): no API key, no quota, but requests are rate-limited without a published number, and the project asks users to keep traffic light by storing observations locally. Daily rates for past days never change, so each one needs to be fetched only once.

This is a backend service used by other features. It has no HTTP endpoint and no UI.

## Scope

- Look up the exchange rate between two currencies for a given day
- Convert a signed amount in cents using the rate of the transaction's day
- Cache past rates in the database so each (day, base, quote) is fetched from the API at most once
- Fetch all missing days of one request in a single API call

## Behaviour

Service: `src/services/currencyConversionService.ts`. Dates are `YYYY-MM-DD`. Currency codes are case-insensitive and normalized to upper case.

| Function | Result |
| --- | --- |
| `getRate(from, to, date)` | Rate for one day: 1 unit of `from` = rate units of `to` |
| `getRates(from, to, dates[])` | Map of date to rate for all given days (duplicates ignored) |
| `convertCents(amountCents, from, to, date)` | Amount in cents of the `to` currency |
| `getRatesWithFallback(from, to, dates[])` | Like `getRates`, but returns `{ rates, approximateDays }` and uses an older cached rate for a day the API cannot give (see Fallback) |

- **Same currency:** the rate is 1, nothing is read from the database or the API
- **Cache hit:** a rate stored in the database is returned without calling the API
- **Cache miss:** all missing days are fetched with one request covering their earliest to latest date, then stored. Days in between that were not asked for are stored too if the API returns them
- **Today and later:** a rate for today is returned but not stored, because it can still change during the day. Past rates are stored
- **Rounding:** the converted amount is rounded to whole cents, half away from zero, so a refund converts to exactly the negative of the matching payment. Amounts are never stored as floating point; the rate is the only decimal value
- **Weekends and holidays:** the API returns a rate for every calendar day, so no fallback to a previous business day is needed

## Errors

| Case | Error |
| --- | --- |
| Code is not exactly three letters | `InvalidCurrencyError`, no API call |
| API answers 422 (unknown currency) | `InvalidCurrencyError` |
| API unreachable, times out (10 s) or answers 429, 5xx or any other non-OK status | `RateServiceError` |
| API response has no rate for a requested day | `RateServiceError` naming the days |
| API answers 200 with a body that cannot be used: not valid JSON (such as an HTML error page), not a list, or an entry without a `YYYY-MM-DD` date or with a rate that is not a number above zero | `RateServiceError`. A rate of 0 would turn every amount into 0, so it is as unusable as a missing one |

When any error occurs, nothing from that call is stored. `getRatesWithFallback` is the exception: it covers `RateServiceError` for single days (see Fallback) and stores the rates the API did return. `InvalidCurrencyError` is never covered by a fallback.

## Converting a list of rows

`convertRowsToCurrency(rows, target)` in `src/services/convertRows.ts` converts every row of a list into the target currency, each with the rate of its own day. The monthly comparison, the category changes and the transactions list all use it, so they share the same rates and rounding. The result is in the same order as the rows. Each row has `amountCents`, `approximate` (an older rate was used) and the row itself.

- **A row in a currency the rate service does not know** (for example a stored typo such as `EUX`) comes back with `amountCents: null`. The other rows are converted as usual. The caller leaves such rows out of its totals and counts them (`unconvertedCount`)
- **Which currency is unknown?** The API answers 422 for a pair without saying which of the two it means. When a currency fails with `InvalidCurrencyError`, the service asks the API about the target currency alone (the target against EUR). If the API knows the target, the failing currency is the row's own and its rows are left unconverted. If the API does not know the target, nothing can be converted and the `InvalidCurrencyError` is raised, so the caller answers 400 `invalid-currency`
- That question is asked at most once per call, however many currencies fail. It is not asked when everything converts, or when the target is EUR
- If the API is down for that question, the `RateServiceError` is raised and the usual outage handling applies. It is not taken as an answer about the currency
- A rate outage is not covered by this: it still raises `RateServiceError` (or uses an older rate, see Fallback)

## Fallback

Used by the monthly comparison and the category changes, so a short outage of the rate API does not break them. `getRate`, `getRates` and `convertCents` stay strict.

- **When:** the API fails, or its answer has no rate for a requested day that is not cached. Days with a cached or fetched rate stay exact
- **Which rate:** the newest stored rate of the same pair dated before the missing day, at most 7 days earlier. Rates fetched in the same call count
- **Not stored:** a fallback rate is never saved, so the day gets its real rate once the API works again
- **Result:** the days that used a fallback are listed in `approximateDays`
- **No usable rate:** if no stored rate of the pair is dated within the 7 days before the missing day, the call fails with `RateServiceError`, as without a fallback

## Data

`ExchangeRate`: date, base, quote, rate (float), fetchedAt. Primary key is (date, base, quote). Storing is idempotent: an existing rate is kept, so concurrent requests for the same day cannot fail on a duplicate.

## Configuration

- `FRANKFURTER_URL`: base URL of the rate API, default `https://api.frankfurter.dev`. Set it to point at a self-hosted instance

## Acceptance criteria

- Asking twice for the same past day calls the API once and stores one row
- Asking for three days that are not cached makes one API call; asking again for two of them plus a new day makes one more call that covers only the new day
- Converting within the same currency never calls the API
- `convertCents(-1000, 'zza', 'ZZB', day)` with rate 0.9 returns -900
- Today's rate is fetched on every call and never stored
- A day missing from the API response fails the whole call and stores nothing
- A malformed currency code is rejected before any API call
- With the API down and yesterday's rate stored, `getRatesWithFallback` returns yesterday's rate for today and lists today in `approximateDays`
- A stored rate 7 days older is used, one 8 days older is not (the call fails)
- A fallback rate is not stored, and the next call with a working API stores and returns the real rate
- If the API returns some of the missing days, those are exact and stored, and only the others fall back
- An invalid currency is never hidden by a fallback
- An answer that cannot be used (invalid JSON, a body that is not a list, a rate of 0 or below, a date that is not `YYYY-MM-DD`) is a `RateServiceError`, never a plain exception. The transactions list then returns without converted amounts, and the comparison uses an older rate or answers 502, as for any other outage

## Out of scope

- Rejecting a currency the rate service does not support when a CSV is imported. It needs the list of supported currencies (the currencies endpoint, a later revision), and it would not fix rows that are already stored
- Using the service in the month-over-month comparison (needs a decision on the user's home currency)
- An HTTP endpoint or a UI for rates
- Retrying or backing off on 429 and 5xx
- A fallback for the strict functions `getRate`, `getRates` and `convertCents`
- Expiring or refreshing stored rates (past rates are treated as final)
- Providers other than the default blended source, and choosing a provider
- Rates for dates in the future

## Dependencies

- `ExchangeRate` table (migration `20261020120000_add_exchange_rate`), which has to be applied to the database
- CSV import (done) as the source of transactions in different currencies

## Open questions

- Which currency is the user's home currency, and is it a user setting or inferred from the most common transaction currency?
- A single date range request also returns the days between far-apart dates (for example 2024 and 2026). Acceptable for now (one request, a few hundred rows), but could be split by gaps if imports get large
- Should a `RateServiceError` during import be surfaced to the user, or should the transaction be kept unconverted and retried later?
- Rates are stored as floats; if converted totals ever have to match a bank to the cent, a decimal type may be needed
