import { jest } from "@jest/globals";
import { onSessionEnded } from "./http";
import { getYearlyHistory } from "./yearlyHistory";

function mockFetchResponse(status: number, body: unknown) {
  const fetchMock = jest.fn(async (_url: string, _init?: RequestInit) => ({
    ok: status < 400,
    status,
    json: async () => body,
  }));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

const MONTHS = [
  {
    month: "2026-01",
    incomeCents: 100000,
    spendingCents: 40000,
    netCents: 60000,
  },
  { month: "2026-02", incomeCents: 0, spendingCents: 0, netCents: 0 },
];

const BODY = {
  code: "yearly-history",
  year: 2026,
  years: [2026, 2025],
  currency: "EUR",
  months: MONTHS,
  totals: { incomeCents: 100000, spendingCents: 40000, netCents: 60000 },
  previousTotals: { incomeCents: 80000, spendingCents: 50000, netCents: 30000 },
  change: { incomePercent: 25, spendingPercent: -20 },
  savingsRatePercent: 60,
  bestMonth: { month: "2026-01", savingsRatePercent: 60 },
  ratesApproximate: true,
  unconvertedCount: 2,
};

describe("getYearlyHistory", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("requests the year and currency when given, and neither otherwise", async () => {
    const fetchMock = mockFetchResponse(200, BODY);

    await getYearlyHistory();
    await getYearlyHistory(2025, "USD");
    await getYearlyHistory(undefined, "USD");

    expect(fetchMock).toHaveBeenNthCalledWith(1, "/api/yearly-history");
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/yearly-history?year=2025&currency=USD",
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      "/api/yearly-history?currency=USD",
    );
  });

  it("returns the year, the months, the totals and the figures", async () => {
    mockFetchResponse(200, BODY);

    expect(await getYearlyHistory()).toEqual({
      ok: true,
      history: {
        year: 2026,
        years: [2026, 2025],
        currency: "EUR",
        months: MONTHS,
        totals: BODY.totals,
        previousTotals: BODY.previousTotals,
        change: { incomePercent: 25, spendingPercent: -20 },
        savingsRatePercent: 60,
        bestMonth: { month: "2026-01", savingsRatePercent: 60 },
        ratesApproximate: true,
        unconvertedCount: 2,
      },
    });
  });

  it("keeps null for a missing percent, rate and best month", async () => {
    mockFetchResponse(200, {
      ...BODY,
      change: { incomePercent: null, spendingPercent: "8" },
      savingsRatePercent: null,
      bestMonth: null,
    });

    const result = await getYearlyHistory();

    expect(result).toMatchObject({
      ok: true,
      history: {
        change: { incomePercent: null, spendingPercent: null },
        savingsRatePercent: null,
        bestMonth: null,
      },
    });
  });

  it("treats a broken best month as none, and a missing count as no unconverted transactions", async () => {
    mockFetchResponse(200, {
      ...BODY,
      bestMonth: { month: "2026-01" },
      ratesApproximate: undefined,
      unconvertedCount: undefined,
    });

    const result = await getYearlyHistory();

    expect(result).toMatchObject({
      ok: true,
      history: {
        bestMonth: null,
        ratesApproximate: false,
        unconvertedCount: 0,
      },
    });
  });

  it.each([
    ["no year", { ...BODY, year: undefined }],
    ["a broken month", { ...BODY, months: [{ month: "2026-01" }] }],
    ["years that are not numbers", { ...BODY, years: ["2026"] }],
    ["no totals", { ...BODY, totals: undefined }],
    ["no previous totals", { ...BODY, previousTotals: { incomeCents: 1 } }],
  ])(
    "returns a generic server error for a success body with %s",
    async (_name, body) => {
      mockFetchResponse(200, body);

      expect(await getYearlyHistory()).toEqual({
        ok: false,
        code: "server-error",
        message: "Something went wrong",
      });
    },
  );

  it("returns the code and message of an error answer", async () => {
    mockFetchResponse(400, {
      code: "invalid-year",
      message: "Year must have four digits, like 2026",
    });

    expect(await getYearlyHistory()).toEqual({
      ok: false,
      code: "invalid-year",
      message: "Year must have four digits, like 2026",
    });
  });

  it("returns a generic server error when an error body has no code and message, or the request fails", async () => {
    mockFetchResponse(500, {});
    const empty = await getYearlyHistory();
    globalThis.fetch = jest.fn(async () => {
      throw new Error("network down");
    }) as unknown as typeof fetch;
    const failed = await getYearlyHistory();

    expect(empty).toEqual({
      ok: false,
      code: "server-error",
      message: "Something went wrong",
    });
    expect(failed).toEqual({
      ok: false,
      code: "server-error",
      message: "Something went wrong",
    });
  });

  it("tells the app that the session ended when the server answers 401", async () => {
    mockFetchResponse(401, {
      code: "unauthenticated",
      message: "Not logged in",
    });
    const listener = jest.fn();
    const stop = onSessionEnded(listener);

    const result = await getYearlyHistory();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      ok: false,
      code: "unauthenticated",
      message: "Not logged in",
    });
    stop();
  });
});
