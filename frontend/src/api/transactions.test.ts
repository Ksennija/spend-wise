import { jest } from "@jest/globals";
import { getTransactions } from "./transactions";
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

const ITEM = {
  id: "t1",
  date: "2026-09-30",
  counterparty: "Bank",
  details: "Account fee",
  amountCents: -490,
  currency: "EUR",
  category: "fees",
};
const BODY = { code: "transactions", month: "2026-09", transactions: [ITEM] };
const SERVER_ERROR = { ok: false, code: "server-error", message: "Something went wrong" };

describe("getTransactions", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("requests /api/transactions without a month, so the server picks the latest month", async () => {
    const fetchMock = mockFetchResponse(200, BODY);

    await getTransactions();

    expect(fetchMock).toHaveBeenCalledWith("/api/transactions");
  });

  it("requests the given month", async () => {
    const fetchMock = mockFetchResponse(200, BODY);

    await getTransactions("2026-08");

    expect(fetchMock).toHaveBeenCalledWith("/api/transactions?month=2026-08");
  });

  it("requests the given currency", async () => {
    const fetchMock = mockFetchResponse(200, BODY);

    await getTransactions(undefined, "USD");

    expect(fetchMock).toHaveBeenCalledWith("/api/transactions?currency=USD");
  });

  it("requests the given month and currency together", async () => {
    const fetchMock = mockFetchResponse(200, BODY);

    await getTransactions("2026-08", "USD");

    expect(fetchMock).toHaveBeenCalledWith("/api/transactions?month=2026-08&currency=USD");
  });

  it("asks for the rows only with convert false, after the month and the currency", async () => {
    const fetchMock = mockFetchResponse(200, BODY);

    await getTransactions("2026-08", "USD", { convert: false });

    expect(fetchMock).toHaveBeenCalledWith("/api/transactions?month=2026-08&currency=USD&convert=false");
  });

  it("asks for the rows only with just a month and convert false", async () => {
    const fetchMock = mockFetchResponse(200, BODY);

    await getTransactions("2026-08", undefined, { convert: false });

    expect(fetchMock).toHaveBeenCalledWith("/api/transactions?month=2026-08&convert=false");
  });

  it("sends no convert at all when convert is true or left out, so the server converts", async () => {
    const fetchMock = mockFetchResponse(200, BODY);

    await getTransactions("2026-08", undefined, { convert: true });
    await getTransactions("2026-08", undefined, {});

    expect(fetchMock).toHaveBeenNthCalledWith(1, "/api/transactions?month=2026-08");
    expect(fetchMock).toHaveBeenNthCalledWith(2, "/api/transactions?month=2026-08");
  });

  it("returns the month and the transactions with their amounts in cents", async () => {
    mockFetchResponse(200, BODY);

    const result = await getTransactions();

    expect(result).toEqual({
      ok: true,
      month: "2026-09",
      currency: undefined,
      ratesAvailable: false,
      ratesApproximate: false,
      unconvertedCount: 0,
      transactions: [{ ...ITEM, convertedAmountCents: null }],
    });
  });

  it("returns an empty list for a month without transactions", async () => {
    mockFetchResponse(200, { code: "transactions", month: "2026-07", transactions: [] });

    expect(await getTransactions("2026-07")).toEqual({
      ok: true,
      month: "2026-07",
      currency: undefined,
      ratesAvailable: false,
      ratesApproximate: false,
      unconvertedCount: 0,
      transactions: [],
    });
  });

  it("returns the currency, the rate flags and the converted amount of each transaction", async () => {
    mockFetchResponse(200, {
      ...BODY,
      currency: "USD",
      ratesAvailable: true,
      ratesApproximate: true,
      transactions: [{ ...ITEM, convertedAmountCents: -530 }],
    });

    const result = await getTransactions();

    expect(result).toEqual({
      ok: true,
      month: "2026-09",
      currency: "USD",
      ratesAvailable: true,
      ratesApproximate: true,
      unconvertedCount: 0,
      transactions: [{ ...ITEM, convertedAmountCents: -530 }],
    });
  });

  it("keeps the list when the rates were not available: no converted amounts, no error", async () => {
    mockFetchResponse(200, {
      ...BODY,
      currency: "EUR",
      ratesAvailable: false,
      ratesApproximate: false,
      transactions: [{ ...ITEM, convertedAmountCents: null }],
    });

    const result = await getTransactions();

    expect(result).toMatchObject({ ok: true, ratesAvailable: false });
    expect(result.ok && result.transactions[0]?.convertedAmountCents).toBeNull();
  });

  it("treats rate flags that are not true or false as false, and a converted amount that is not a number as none", async () => {
    mockFetchResponse(200, {
      ...BODY,
      currency: 5,
      ratesAvailable: "yes",
      ratesApproximate: 1,
      transactions: [{ ...ITEM, convertedAmountCents: "-530" }],
    });

    const result = await getTransactions();

    expect(result).toMatchObject({ ok: true, currency: undefined, ratesAvailable: false, ratesApproximate: false });
    expect(result.ok && result.transactions[0]?.convertedAmountCents).toBeNull();
  });

  it("returns the code and message of an error response", async () => {
    mockFetchResponse(400, { code: "invalid-month", message: "Month must look like 2026-08" });

    expect(await getTransactions("abc")).toEqual({
      ok: false,
      code: "invalid-month",
      message: "Month must look like 2026-08",
    });
  });

  it("returns a generic server error when a success body is missing fields", async () => {
    mockFetchResponse(200, { code: "transactions", month: "2026-09" });

    expect(await getTransactions()).toEqual(SERVER_ERROR);
  });

  it("returns a generic server error when a transaction has the wrong shape", async () => {
    mockFetchResponse(200, { ...BODY, transactions: [{ ...ITEM, amountCents: "-490" }] });

    expect(await getTransactions()).toEqual(SERVER_ERROR);
  });

  it("returns a generic server error when a transaction has no category", async () => {
    const { category: _category, ...withoutCategory } = ITEM;
    mockFetchResponse(200, { ...BODY, transactions: [withoutCategory] });

    expect(await getTransactions()).toEqual(SERVER_ERROR);
  });

  it("returns a generic server error when an error body has no code and message", async () => {
    mockFetchResponse(500, { oops: true });

    expect(await getTransactions()).toEqual(SERVER_ERROR);
  });

  it("returns a generic server error when the request fails", async () => {
    globalThis.fetch = jest.fn(async () => {
      throw new Error("network down");
    }) as unknown as typeof fetch;

    expect(await getTransactions()).toEqual(SERVER_ERROR);
  });

  it("passes on how many transactions are listed without a converted amount because their currency cannot be converted", async () => {
    mockFetchResponse(200, {
      ...BODY,
      currency: "EUR",
      ratesAvailable: true,
      ratesApproximate: false,
      unconvertedCount: 1,
      transactions: [{ ...ITEM, convertedAmountCents: null }],
    });

    const result = await getTransactions();

    expect(result).toMatchObject({ ok: true, ratesAvailable: true, unconvertedCount: 1 });
    expect(result.ok && result.transactions[0]?.convertedAmountCents).toBeNull();
  });

  it.each([[undefined], [null], [-1], [1.5], ["2"], [true]])(
    "counts none when the server sends %p as the unconverted count",
    async (value) => {
      mockFetchResponse(200, { ...BODY, unconvertedCount: value });

      const result = await getTransactions();

      expect(result).toMatchObject({ ok: true, unconvertedCount: 0 });
    },
  );

  it("tells the app that the session ended when the server answers 401", async () => {
    mockFetchResponse(401, { code: "unauthenticated", message: "Not logged in" });
    const listener = jest.fn();
    const stop = onSessionEnded(listener);

    const result = await getTransactions();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ ok: false, code: "unauthenticated", message: "Not logged in" });
    stop();
  });
});
