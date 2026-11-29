import { jest } from "@jest/globals";
import { fetchRatesFromFrankfurter, InvalidCurrencyError, RateServiceError } from "./frankfurterClient.js";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function mockFetch(response: Response | Error) {
  return jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async () => (response instanceof Error ? Promise.reject(response) : response));
}

describe("fetchRatesFromFrankfurter", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("asks for the pair and the range in one request and returns the date and rate of each day", async () => {
    const fetchMock = mockFetch(
      json([
        { date: "2026-08-01", rate: 1.5, base: "ZUC", quote: "EUR" },
        { date: "2026-08-02", rate: 1.25 },
      ])
    );

    const rates = await fetchRatesFromFrankfurter("ZUC", "EUR", "2026-08-01", "2026-08-02");

    expect(String(fetchMock.mock.calls[0]![0])).toContain("/v2/rates?base=ZUC&quotes=EUR&from=2026-08-01&to=2026-08-02");
    expect(rates).toEqual([
      { date: "2026-08-01", rate: 1.5 },
      { date: "2026-08-02", rate: 1.25 },
    ]);
  });

  it("returns an empty list for an empty answer", async () => {
    mockFetch(json([]));

    expect(await fetchRatesFromFrankfurter("ZUC", "EUR", "2026-08-01", "2026-08-01")).toEqual([]);
  });

  it("raises an unknown currency error for a 422", async () => {
    mockFetch(new Response(null, { status: 422 }));

    await expect(fetchRatesFromFrankfurter("ZUC", "EUR", "2026-08-01", "2026-08-01")).rejects.toThrow(
      InvalidCurrencyError
    );
  });

  it.each([[429], [500], [503], [404]])("raises a rate service error for a %i", async (status) => {
    mockFetch(new Response(null, { status }));

    await expect(fetchRatesFromFrankfurter("ZUC", "EUR", "2026-08-01", "2026-08-01")).rejects.toThrow(
      RateServiceError
    );
  });

  it("raises a rate service error when the service cannot be reached", async () => {
    mockFetch(new Error("network down"));

    await expect(fetchRatesFromFrankfurter("ZUC", "EUR", "2026-08-01", "2026-08-01")).rejects.toThrow(
      RateServiceError
    );
  });

  describe("an answer that cannot be used", () => {
    it("raises a rate service error when the body is not valid JSON, such as an HTML error page", async () => {
      mockFetch(new Response("<html>Bad gateway</html>", { status: 200 }));

      await expect(fetchRatesFromFrankfurter("ZUC", "EUR", "2026-08-01", "2026-08-01")).rejects.toThrow(
        RateServiceError
      );
    });

    it.each([
      ["an object", { message: "nope" }],
      ["null", null],
      ["a string", "rates"],
      ["a number", 42],
    ])("raises a rate service error when the body is %s and not a list", async (_name, body) => {
      mockFetch(json(body));

      await expect(fetchRatesFromFrankfurter("ZUC", "EUR", "2026-08-01", "2026-08-01")).rejects.toThrow(
        RateServiceError
      );
    });

    it.each([
      ["a rate of zero", { date: "2026-08-01", rate: 0 }],
      ["a negative rate", { date: "2026-08-01", rate: -1.2 }],
      ["a rate that is text", { date: "2026-08-01", rate: "1.2" }],
      ["a missing rate", { date: "2026-08-01" }],
      ["a rate that is null", { date: "2026-08-01", rate: null }],
      ["a date that is not YYYY-MM-DD", { date: "2026-8-1", rate: 1.2 }],
      ["a missing date", { rate: 1.2 }],
      ["an entry that is null", null],
      ["an entry that is a number", 7],
    ])("raises a rate service error for %s", async (_name, entry) => {
      mockFetch(json([{ date: "2026-08-02", rate: 1.1 }, entry]));

      await expect(fetchRatesFromFrankfurter("ZUC", "EUR", "2026-08-01", "2026-08-02")).rejects.toThrow(
        RateServiceError
      );
    });
  });
});
