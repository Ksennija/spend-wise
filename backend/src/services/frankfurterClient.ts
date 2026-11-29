import type { StoredRate } from "../db/exchangeRateRepository.js";

const BASE_URL = process.env.FRANKFURTER_URL ?? "https://api.frankfurter.dev";

export class InvalidCurrencyError extends Error {}
export class RateServiceError extends Error {}

export type FetchRates = (
  base: string,
  quote: string,
  fromDate: string,
  toDate: string
) => Promise<StoredRate[]>;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// The answer is only trusted when it is a list of { date, rate } with a real date and a rate above
// zero. A rate of 0 would silently convert every amount to 0, so it is as unusable as a missing
// one. Anything else means the service is not working properly, which is an outage for us.
function toStoredRates(body: unknown): StoredRate[] {
  if (!Array.isArray(body)) {
    throw new RateServiceError("Exchange rate service sent an answer that is not a list of rates");
  }
  return body.map((entry) => {
    const { date, rate } = (entry ?? {}) as { date?: unknown; rate?: unknown };
    if (
      typeof date !== "string" ||
      !DATE_PATTERN.test(date) ||
      typeof rate !== "number" ||
      !Number.isFinite(rate) ||
      rate <= 0
    ) {
      throw new RateServiceError("Exchange rate service sent a rate that cannot be used");
    }
    return { date, rate };
  });
}

// One request returns the daily rates for the whole date range (weekends included).
export const fetchRatesFromFrankfurter: FetchRates = async (
  base,
  quote,
  fromDate,
  toDate
) => {
  const url = `${BASE_URL}/v2/rates?base=${base}&quotes=${quote}&from=${fromDate}&to=${toDate}`;
  let response: Response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  } catch {
    throw new RateServiceError("Exchange rate service is unreachable");
  }
  if (response.status === 422)
    throw new InvalidCurrencyError(`Unsupported currency: ${base}/${quote}`);
  if (!response.ok)
    throw new RateServiceError(
      `Exchange rate service returned ${response.status}`
    );

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new RateServiceError("Exchange rate service sent an answer that is not valid JSON");
  }
  return toStoredRates(body);
};
