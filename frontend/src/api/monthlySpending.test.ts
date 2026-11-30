import { jest } from "@jest/globals";
import { getMonthlySpending } from "./monthlySpending";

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
  code: "monthly-spending",
  month: "2026-08",
  currency: "EUR",
  months: [
    { month: "2026-07", spendingCents: 1000 },
    { month: "2026-08", spendingCents: 2000 },
  ],
};

describe("getMonthlySpending", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("requests the month and currency when given, and neither otherwise", async () => {
    const fetchMock = mockFetchResponse(200, BODY);

    await getMonthlySpending();
    await getMonthlySpending("2026-08", "USD");

    expect(fetchMock).toHaveBeenNthCalledWith(1, "/api/monthly-spending");
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/monthly-spending?month=2026-08&currency=USD"
    );
  });

  it("returns the months, and none left out when the server sends no count", async () => {
    mockFetchResponse(200, BODY);

    expect(await getMonthlySpending()).toEqual({
      ok: true,
      monthlySpending: {
        month: "2026-08",
        currency: "EUR",
        months: BODY.months,
        ratesApproximate: false,
        unconvertedCount: 0,
      },
    });
  });

  it("treats an answer with a broken month as a server error", async () => {
    mockFetchResponse(200, { ...BODY, months: [{ month: "2026-07" }] });

    expect(await getMonthlySpending()).toEqual({
      ok: false,
      code: "server-error",
      message: "Something went wrong",
    });
  });

  it("returns the code and message of an error answer", async () => {
    mockFetchResponse(502, {
      code: "rates-unavailable",
      message: "Exchange rates are currently unavailable",
    });

    expect(await getMonthlySpending()).toEqual({
      ok: false,
      code: "rates-unavailable",
      message: "Exchange rates are currently unavailable",
    });
  });
});
