import { jest } from "@jest/globals";
import { getComparison } from "./comparison";
import { onSessionEnded } from "./http";

function mockFetchResponse(status: number, body: unknown) {
  const fetchMock = jest.fn(async (_url: string, _init?: RequestInit) => ({
    ok: status < 400,
    status,
    json: async () => body,
  }));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

const BODY = {
  code: "comparison",
  month: "2026-09",
  previousMonth: "2026-08",
  currency: "EUR",
  current: { spendingCents: 296000, incomeCents: 320000, netCents: 24000 },
  previous: { spendingCents: 259000, incomeCents: 310000, netCents: 51000 },
  change: {
    spendingCents: 37000,
    incomeCents: 10000,
    netCents: -27000,
    spendingPercent: 14.3,
    incomePercent: 3.2,
  },
};

describe("getComparison", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("returns the largest category, and null when the server sends none or a broken one", async () => {
    mockFetchResponse(200, {
      ...BODY,
      largestCategory: { category: "housing", spendingCents: 85000, percent: 46 },
    });
    const withCategory = await getComparison();
    mockFetchResponse(200, { ...BODY, largestCategory: null });
    const withNull = await getComparison();
    mockFetchResponse(200, { ...BODY, largestCategory: { category: "housing" } });
    const broken = await getComparison();

    expect(withCategory.ok && withCategory.comparison.largestCategory).toEqual({
      category: "housing",
      spendingCents: 85000,
      percent: 46,
    });
    expect(withNull.ok && withNull.comparison.largestCategory).toBeNull();
    expect(broken.ok && broken.comparison.largestCategory).toBeNull();
  });

  it("returns the categories, and skips a broken one", async () => {
    mockFetchResponse(200, {
      ...BODY,
      categories: [
        { category: "housing", spendingCents: 85000, percent: 46 },
        { category: "groceries" },
        { category: "fees", spendingCents: 500, percent: 0.3 },
      ],
    });

    const result = await getComparison();

    expect(result.ok && result.comparison.categories).toEqual([
      { category: "housing", spendingCents: 85000, percent: 46 },
      { category: "fees", spendingCents: 500, percent: 0.3 },
    ]);
  });

  it("requests /api/comparison without a month, so the server picks the latest month", async () => {
    const fetchMock = mockFetchResponse(200, BODY);

    await getComparison();

    expect(fetchMock).toHaveBeenCalledWith("/api/comparison");
  });

  it("requests the given month", async () => {
    const fetchMock = mockFetchResponse(200, BODY);

    await getComparison("2026-08");

    expect(fetchMock).toHaveBeenCalledWith("/api/comparison?month=2026-08");
  });

  it("requests the given currency", async () => {
    const fetchMock = mockFetchResponse(200, BODY);

    await getComparison(undefined, "USD");

    expect(fetchMock).toHaveBeenCalledWith("/api/comparison?currency=USD");
  });

  it("requests the given month and currency together", async () => {
    const fetchMock = mockFetchResponse(200, BODY);

    await getComparison("2026-08", "USD");

    expect(fetchMock).toHaveBeenCalledWith("/api/comparison?month=2026-08&currency=USD");
  });

  it("sends no currency when none is given", async () => {
    const fetchMock = mockFetchResponse(200, BODY);

    await getComparison("2026-08");

    expect(fetchMock).toHaveBeenCalledWith("/api/comparison?month=2026-08");
  });

  it("returns the code and message of an invalid-currency error", async () => {
    mockFetchResponse(400, { code: "invalid-currency", message: "Unsupported currency: EUR/XYZ" });

    expect(await getComparison(undefined, "XYZ")).toEqual({
      ok: false,
      code: "invalid-currency",
      message: "Unsupported currency: EUR/XYZ",
    });
  });

  it("returns the months, currency, totals and change in cents", async () => {
    mockFetchResponse(200, BODY);

    const result = await getComparison();

    expect(result).toEqual({
      ok: true,
      comparison: {
        month: "2026-09",
        previousMonth: "2026-08",
        currency: "EUR",
        current: { spendingCents: 296000, incomeCents: 320000, netCents: 24000 },
        previous: { spendingCents: 259000, incomeCents: 310000, netCents: 51000 },
        change: {
          spendingCents: 37000,
          incomeCents: 10000,
          netCents: -27000,
          spendingPercent: 14.3,
          incomePercent: 3.2,
        },
        largestCategory: null,
        categories: [],
        ratesApproximate: false,
        unconvertedCount: 0,
      },
    });
  });

  it("returns the percent change as null when the server sends null", async () => {
    mockFetchResponse(200, {
      ...BODY,
      change: { ...BODY.change, spendingPercent: null, incomePercent: null },
    });

    const result = await getComparison();

    expect(result).toMatchObject({
      ok: true,
      comparison: { change: { spendingPercent: null, incomePercent: null } },
    });
  });

  it("treats a missing or invalid percent as null", async () => {
    mockFetchResponse(200, {
      ...BODY,
      change: { spendingCents: 37000, incomeCents: 10000, netCents: -27000, spendingPercent: "14.3" },
    });

    const result = await getComparison();

    expect(result).toMatchObject({
      ok: true,
      comparison: { change: { spendingPercent: null, incomePercent: null } },
    });
  });

  it("passes on that the rates are approximate", async () => {
    mockFetchResponse(200, { ...BODY, ratesApproximate: true });

    const result = await getComparison();

    expect(result).toMatchObject({ ok: true, comparison: { ratesApproximate: true } });
  });

  it("returns the code and message of a rates-unavailable error", async () => {
    mockFetchResponse(502, { code: "rates-unavailable", message: "Exchange rates are currently unavailable" });

    expect(await getComparison()).toEqual({
      ok: false,
      code: "rates-unavailable",
      message: "Exchange rates are currently unavailable",
    });
  });

  it("returns a generic server error when a success body is missing fields", async () => {
    mockFetchResponse(200, { code: "comparison", month: "2026-09" });

    expect(await getComparison()).toEqual({ ok: false, code: "server-error", message: "Something went wrong" });
  });

  it("returns a generic server error when an error body has no code and message", async () => {
    mockFetchResponse(500, {});

    expect(await getComparison()).toEqual({ ok: false, code: "server-error", message: "Something went wrong" });
  });

  it("returns a generic server error when the request fails", async () => {
    globalThis.fetch = jest.fn(async () => {
      throw new Error("network down");
    }) as unknown as typeof fetch;

    expect(await getComparison()).toEqual({ ok: false, code: "server-error", message: "Something went wrong" });
  });

  it("passes on how many transactions were left out because their currency cannot be converted", async () => {
    mockFetchResponse(200, { ...BODY, unconvertedCount: 2 });

    const result = await getComparison();

    expect(result).toMatchObject({ ok: true, comparison: { unconvertedCount: 2 } });
  });

  it.each([[undefined], [null], [-1], [1.5], ["2"], [true]])(
    "counts none when the server sends %p as the unconverted count",
    async (value) => {
      mockFetchResponse(200, { ...BODY, unconvertedCount: value });

      const result = await getComparison();

      expect(result).toMatchObject({ ok: true, comparison: { unconvertedCount: 0 } });
    },
  );

  it("tells the app that the session ended when the server answers 401", async () => {
    mockFetchResponse(401, { code: "unauthenticated", message: "Not logged in" });
    const listener = jest.fn();
    const stop = onSessionEnded(listener);

    const result = await getComparison();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ ok: false, code: "unauthenticated", message: "Not logged in" });
    stop();
  });
});
