import { jest } from "@jest/globals";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CurrencyProvider } from "../context/CurrencyProvider";
import { useCurrency } from "../hooks/useCurrency";
import InsightsPage from "./InsightsPage";

const COMPARISON = {
  status: 200,
  body: {
    code: "comparison",
    month: "2026-09",
    previousMonth: "2026-08",
    currency: "EUR",
    current: { spendingCents: 184530, incomeCents: 300000, netCents: 115470 },
    previous: { spendingCents: 170210, incomeCents: 300000, netCents: 129790 },
    change: {
      spendingCents: 14320,
      incomeCents: 0,
      netCents: -14320,
      spendingPercent: 8.4,
      incomePercent: 0,
    },
    largestCategory: {
      category: "housing",
      spendingCents: 85000,
      percent: 46.1,
    },
    categories: [
      { category: "housing", spendingCents: 85000, percent: 46.1 },
      { category: "groceries", spendingCents: 30000, percent: 16.3 },
    ],
    ratesApproximate: false,
    unconvertedCount: 0,
  },
};

const MONTHLY = {
  status: 200,
  body: {
    code: "monthly-spending",
    month: "2026-09",
    currency: "EUR",
    months: [
      { month: "2026-04", spendingCents: 88000 },
      { month: "2026-05", spendingCents: 105000 },
      { month: "2026-06", spendingCents: 0 },
      { month: "2026-07", spendingCents: 122000 },
      { month: "2026-08", spendingCents: 170210 },
      { month: "2026-09", spendingCents: 184530 },
    ],
    ratesApproximate: false,
    unconvertedCount: 0,
  },
};

// Routes fetch calls by URL; each route returns the next queued response. The summary cards ask
// for /api/comparison. Those requests are answered with `comparison` and are not counted in the
// returned mock, so the tests of the category changes keep counting only their own requests. The
// chart asks for /api/monthly-spending and is answered with `monthly` the same way.
function mockApi(
  routes: Record<string, { status: number; body: unknown }[]>,
  comparison: { status: number; body: unknown } = COMPARISON,
  monthly: { status: number; body: unknown } = MONTHLY,
) {
  const fetchMock = jest.fn(async (url: string) => {
    const response = routes[url]?.shift();
    if (!response) throw new Error(`Unexpected request: ${url}`);
    return {
      ok: response.status < 400,
      status: response.status,
      json: async () => response.body,
    };
  });
  const answer = (response: { status: number; body: unknown }) => ({
    ok: response.status < 400,
    status: response.status,
    json: async () => response.body,
  });
  globalThis.fetch = (async (url: string) =>
    url.startsWith("/api/comparison")
      ? answer(comparison)
      : url.startsWith("/api/monthly-spending")
      ? answer(monthly)
      : fetchMock(url)) as unknown as typeof fetch;
  return fetchMock;
}

const NO_TRANSACTIONS = {
  status: 200,
  body: {
    code: "category-changes",
    month: "2026-11",
    currency: "EUR",
    hasTransactions: false,
    changes: [],
  },
};

const WITH_CHANGES = {
  status: 200,
  body: {
    code: "category-changes",
    month: "2026-09",
    currency: "EUR",
    hasTransactions: true,
    changes: [
      { category: "shopping", direction: "up", amountCents: 5995 },
      { category: "other", direction: "down", amountCents: 2500 },
    ],
  },
};

const NO_CHANGES = {
  status: 200,
  body: {
    code: "category-changes",
    month: "2026-09",
    currency: "EUR",
    hasTransactions: true,
    changes: [],
  },
};

describe("InsightsPage", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("shows only 'No transactions yet this month.' when the user has no transactions (Test Case 15)", async () => {
    const fetchMock = mockApi({ "/api/category-changes": [NO_TRANSACTIONS] });

    render(<InsightsPage />);

    expect(
      await screen.findByText("No transactions yet this month."),
    ).not.toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
    expect(
      screen.queryByRole("heading", { name: /changed this month/ }),
    ).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("shows Loading… first, then the headline and the table (Test Cases 19 and 1)", async () => {
    mockApi({ "/api/category-changes": [WITH_CHANGES] });

    render(<InsightsPage />);

    expect(screen.getByRole("status").textContent).toMatch(/loading/i);
    expect(
      await screen.findByRole("heading", {
        name: "🔎 2 things changed this month",
      }),
    ).not.toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("cell", { name: "Shopping" })).not.toBeNull();
    expect(screen.getByRole("cell", { name: "Increase €60" })).not.toBeNull();
    expect(screen.getByRole("cell", { name: "Decrease €25" })).not.toBeNull();
  });

  it("shows the title and a subtitle, and the month of the data as a pill once it has loaded", async () => {
    mockApi({ "/api/category-changes": [WITH_CHANGES] });

    render(<InsightsPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Insights" }),
    ).not.toBeNull();
    expect(
      screen.getByText("What changed in your spending this month"),
    ).not.toBeNull();
    expect(screen.queryByText("September 2026")).toBeNull();
    expect(await screen.findByText("September 2026")).not.toBeNull();
  });

  it("shows the month pill with the empty message too", async () => {
    mockApi({ "/api/category-changes": [NO_CHANGES] });

    render(<InsightsPage />);

    expect(await screen.findByText("September 2026")).not.toBeNull();
  });

  it("has no month pill when the data could not be loaded", async () => {
    mockApi({
      "/api/category-changes": [
        {
          status: 500,
          body: { code: "server-error", message: "Something went wrong" },
        },
      ],
    });

    render(<InsightsPage />);

    await screen.findByRole("alert");
    expect(screen.queryByText(/20\d\d$/)).toBeNull();
  });

  it("tells the user how many transactions are left out because their currency cannot be converted, and still shows the table", async () => {
    mockApi({
      "/api/category-changes": [
        { status: 200, body: { ...WITH_CHANGES.body, unconvertedCount: 1 } },
      ],
    });

    render(<InsightsPage />);

    expect((await screen.findByRole("note")).textContent).toBe(
      "1 transaction in a currency we can't convert is not included.",
    );
    expect(screen.getByRole("table")).not.toBeNull();
  });

  it("uses the plural for more than one such transaction", async () => {
    mockApi({
      "/api/category-changes": [
        { status: 200, body: { ...WITH_CHANGES.body, unconvertedCount: 3 } },
      ],
    });

    render(<InsightsPage />);

    expect((await screen.findByRole("note")).textContent).toBe(
      "3 transactions in currencies we can't convert are not included.",
    );
  });

  it("shows no note when none are left out, or when the answer has no count", async () => {
    mockApi({ "/api/category-changes": [WITH_CHANGES] });

    render(<InsightsPage />);
    await screen.findByRole("table");

    expect(screen.queryByRole("note")).toBeNull();
  });

  it("shows both notes when some amounts use an older rate and some transactions are left out", async () => {
    mockApi({
      "/api/category-changes": [
        {
          status: 200,
          body: {
            ...WITH_CHANGES.body,
            ratesApproximate: true,
            unconvertedCount: 2,
          },
        },
      ],
    });

    render(<InsightsPage />);
    await screen.findByRole("table");

    expect(screen.getAllByRole("note").map((note) => note.textContent)).toEqual(
      [
        "Some amounts use an older exchange rate because current rates are unavailable.",
        "2 transactions in currencies we can't convert are not included.",
      ],
    );
  });

  it("shows the note even when no spending changed", async () => {
    mockApi({
      "/api/category-changes": [
        { status: 200, body: { ...NO_CHANGES.body, unconvertedCount: 1 } },
      ],
    });

    render(<InsightsPage />);

    expect((await screen.findByRole("note")).textContent).toMatch(
      /1 transaction/,
    );
    expect(
      screen.getByText(
        "No spending changes compared to the same days last month.",
      ),
    ).not.toBeNull();
  });

  it("shows a notice above the table when some amounts use an older exchange rate (Criterion 8)", async () => {
    mockApi({
      "/api/category-changes": [
        { status: 200, body: { ...WITH_CHANGES.body, ratesApproximate: true } },
      ],
    });

    render(<InsightsPage />);

    expect((await screen.findByRole("note")).textContent).toBe(
      "Some amounts use an older exchange rate because current rates are unavailable.",
    );
    expect(screen.getByRole("table")).not.toBeNull();
  });

  it("shows 'No spending changes…' when no category changed by 1 euro or more (Test Case 16)", async () => {
    mockApi({ "/api/category-changes": [NO_CHANGES] });

    render(<InsightsPage />);

    expect(
      await screen.findByText(
        "No spending changes compared to the same days last month.",
      ),
    ).not.toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
    expect(
      screen.queryByRole("heading", { name: /changed this month/ }),
    ).toBeNull();
  });

  it("shows an alert with Retry after an error, and the table after a successful retry (Test Case 20)", async () => {
    const fetchMock = mockApi({
      "/api/category-changes": [
        {
          status: 500,
          body: { code: "server-error", message: "Something went wrong" },
        },
        WITH_CHANGES,
      ],
    });

    render(<InsightsPage />);

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Something went wrong",
    );
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByRole("heading", {
        name: "🔎 2 things changed this month",
      }),
    ).not.toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("shows a friendly message when exchange rates are unavailable", async () => {
    mockApi({
      "/api/category-changes": [
        {
          status: 502,
          body: {
            code: "rates-unavailable",
            message: "Exchange rates are currently unavailable",
          },
        },
      ],
    });

    render(<InsightsPage />);

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Exchange rates are currently unavailable. Try again in a moment.",
    );
  });

  it("shows the spending of the month and how it changed as two summary cards", async () => {
    mockApi({ "/api/category-changes": [WITH_CHANGES] });

    render(<InsightsPage />);

    const spent = await screen.findByRole("article", {
      name: "Spent this month",
    });
    expect(spent.textContent).toContain("€1,845.30");
    expect(spent.textContent).toContain("↑ €143.20 vs August");
    const change = screen.getByRole("article", { name: "Change vs. August" });
    expect(change.textContent).toContain("+8.4%");
    expect(change.textContent).toContain("€143.20 more");
  });

  it("shows a dash when the previous month had no spending to compare with", async () => {
    mockApi(
      { "/api/category-changes": [WITH_CHANGES] },
      {
        status: 200,
        body: {
          ...COMPARISON.body,
          previous: { spendingCents: 0, incomeCents: 0, netCents: 0 },
          change: {
            ...COMPARISON.body.change,
            spendingCents: 184530,
            spendingPercent: null,
          },
        },
      },
    );

    render(<InsightsPage />);

    const change = await screen.findByRole("article", {
      name: "Change vs. August",
    });
    expect(change.textContent).toContain("—");
    expect(change.textContent).toContain("no transactions in August");
  });

  it("shows the largest category with its amount and share of spending", async () => {
    mockApi({ "/api/category-changes": [WITH_CHANGES] });

    render(<InsightsPage />);

    const largest = await screen.findByRole("article", {
      name: "Largest category",
    });
    expect(largest.textContent).toContain("Housing");
    expect(largest.textContent).toContain("€850.00 · 46% of spending");
  });

  it("keeps the Largest category card, empty, when the month has no spending", async () => {
    mockApi(
      { "/api/category-changes": [WITH_CHANGES] },
      {
        status: 200,
        body: { ...COMPARISON.body, largestCategory: null },
      },
    );

    render(<InsightsPage />);

    const largest = await screen.findByRole("article", {
      name: "Largest category",
    });
    expect(largest.textContent).toContain("—");
    expect(largest.textContent).toContain("no spending this month");
    expect(screen.getAllByRole("article")).toHaveLength(3);
  });

  it("shows where the money goes under the cards", async () => {
    mockApi({ "/api/category-changes": [WITH_CHANGES] });

    render(<InsightsPage />);

    const card = await screen.findByRole("region", {
      name: "Where your money goes",
    });
    expect(card.textContent).toContain("Housing46%");
    expect(card.textContent).toContain("Groceries16%");
  });

  it("shows the monthly spending chart with a label for each month", async () => {
    mockApi({ "/api/category-changes": [WITH_CHANGES] });

    render(<InsightsPage />);

    const card = await screen.findByRole("region", {
      name: "Monthly spending",
    });
    expect(
      within(card).getAllByRole("listitem").map((item) => item.textContent)
    ).toEqual(["Apr", "May", "Jun", "Jul", "Aug", "Sep"]);
    expect(within(card).getByRole("img").getAttribute("aria-label")).toBe(
      "Spending per month: Apr €880.00, May €1,050.00, Jun €0.00, Jul €1,220.00, Aug €1,702.10, Sep €1,845.30"
    );
  });

  it("still shows the rest when the monthly chart could not be loaded, and says so", async () => {
    mockApi(
      { "/api/category-changes": [WITH_CHANGES] },
      COMPARISON,
      {
        status: 500,
        body: { code: "server-error", message: "Something went wrong" },
      }
    );

    render(<InsightsPage />);

    expect(
      await screen.findByText("The monthly chart could not be loaded.")
    ).not.toBeNull();
    expect(screen.getByRole("table")).not.toBeNull();
    expect(screen.getAllByRole("article")).toHaveLength(3);
  });

  it("says so in the chart card when there was no spending in the months", async () => {
    mockApi({ "/api/category-changes": [WITH_CHANGES] }, COMPARISON, {
      status: 200,
      body: {
        ...MONTHLY.body,
        months: MONTHLY.body.months.map((m) => ({ ...m, spendingCents: 0 })),
      },
    });

    render(<InsightsPage />);

    expect(
      await screen.findByText("No spending in these months.")
    ).not.toBeNull();
  });

  it("has no summary cards when the user has no transactions", async () => {
    mockApi({ "/api/category-changes": [NO_TRANSACTIONS] });

    render(<InsightsPage />);

    await screen.findByText("No transactions yet this month.");
    expect(screen.queryByRole("article")).toBeNull();
  });

  it("still shows the table when the summary could not be loaded, and says so", async () => {
    mockApi(
      { "/api/category-changes": [WITH_CHANGES] },
      {
        status: 500,
        body: { code: "server-error", message: "Something went wrong" },
      },
    );

    render(<InsightsPage />);

    expect(
      await screen.findByText(
        "The summary for this month could not be loaded.",
      ),
    ).not.toBeNull();
    expect(screen.getByRole("table")).not.toBeNull();
    expect(screen.queryByRole("article")).toBeNull();
  });

  describe("currency", () => {
    // Shows what the provider holds and lets a test choose a currency, as the dropdown does.
    function CurrencyProbe() {
      const { current, selected, choose } = useCurrency();
      return (
        <div>
          <p data-testid="current">{current ?? "none"}</p>
          <p data-testid="selected">{selected ?? "none"}</p>
          <button type="button" onClick={() => choose("GBP")}>
            Pick GBP
          </button>
        </div>
      );
    }

    function renderWithCurrency() {
      render(
        <CurrencyProvider>
          <CurrencyProbe />
          <InsightsPage />
        </CurrencyProvider>,
      );
    }

    const inCurrency = (currency: string) => ({
      status: 200,
      body: { ...WITH_CHANGES.body, currency },
    });
    const urls = (fetchMock: { mock: { calls: unknown[][] } }) =>
      fetchMock.mock.calls.map(([url]) => String(url));

    beforeEach(() => {
      localStorage.clear();
    });

    it("asks for no currency when none is chosen, and reports the one the server used", async () => {
      const fetchMock = mockApi({ "/api/category-changes": [WITH_CHANGES] });

      renderWithCurrency();
      await screen.findByRole("cell", { name: "Increase €60" });

      expect(urls(fetchMock)).toEqual(["/api/category-changes"]);
      await waitFor(() =>
        expect(screen.getByTestId("current").textContent).toBe("EUR"),
      );
      expect(screen.getByTestId("selected").textContent).toBe("none");
    });

    it("asks for the saved currency from the start, and shows the amounts in it", async () => {
      localStorage.setItem("spendwise.currency", "USD");
      const fetchMock = mockApi({
        "/api/category-changes?currency=USD": [inCurrency("USD")],
      });

      renderWithCurrency();

      expect(
        await screen.findByRole("cell", { name: "Increase $60" }),
      ).not.toBeNull();
      expect(urls(fetchMock)).toEqual(["/api/category-changes?currency=USD"]);
      await waitFor(() =>
        expect(screen.getByTestId("current").textContent).toBe("USD"),
      );
    });

    it("loads again, in the new currency, when the user chooses one", async () => {
      const fetchMock = mockApi({
        "/api/category-changes": [WITH_CHANGES],
        "/api/category-changes?currency=GBP": [inCurrency("GBP")],
      });
      renderWithCurrency();
      await screen.findByRole("cell", { name: "Increase €60" });

      await userEvent.click(screen.getByRole("button", { name: "Pick GBP" }));

      expect(
        await screen.findByRole("cell", { name: "Increase £60" }),
      ).not.toBeNull();
      expect(urls(fetchMock)).toEqual([
        "/api/category-changes",
        "/api/category-changes?currency=GBP",
      ]);
      expect(screen.getByTestId("selected").textContent).toBe("GBP");
    });

    it("shows Loading…, not the old amounts, while it loads again in the new currency", async () => {
      let release: (value: unknown) => void = () => {};
      const pending = new Promise((resolve) => {
        release = resolve;
      });
      globalThis.fetch = jest.fn(async (url: string) => {
        if (url === "/api/category-changes") {
          return { ok: true, status: 200, json: async () => WITH_CHANGES.body };
        }
        await pending;
        return {
          ok: true,
          status: 200,
          json: async () => inCurrency("GBP").body,
        };
      }) as unknown as typeof fetch;
      renderWithCurrency();
      await screen.findByRole("cell", { name: "Increase €60" });

      await userEvent.click(screen.getByRole("button", { name: "Pick GBP" }));

      expect(screen.getByRole("status").textContent).toMatch(/loading/i);
      expect(screen.queryByRole("cell", { name: "Increase €60" })).toBeNull();
      release(undefined);
      expect(
        await screen.findByRole("cell", { name: "Increase £60" }),
      ).not.toBeNull();
    });

    it("keeps the saved currency when the answer says some transactions are left out", async () => {
      localStorage.setItem("spendwise.currency", "USD");
      const answer = inCurrency("USD");
      const fetchMock = mockApi({
        "/api/category-changes?currency=USD": [
          { ...answer, body: { ...answer.body, unconvertedCount: 2 } },
        ],
      });

      renderWithCurrency();
      await screen.findByRole("note");

      expect(urls(fetchMock)).toEqual(["/api/category-changes?currency=USD"]);
      expect(localStorage.getItem("spendwise.currency")).toBe("USD");
      expect(screen.getByTestId("selected").textContent).toBe("USD");
    });

    it("forgets a saved currency the server rejects, asks again without it and shows no error", async () => {
      localStorage.setItem("spendwise.currency", "XYZ");
      const fetchMock = mockApi({
        "/api/category-changes?currency=XYZ": [
          {
            status: 400,
            body: {
              code: "invalid-currency",
              message: "Unsupported currency: EUR/XYZ",
            },
          },
        ],
        "/api/category-changes": [WITH_CHANGES],
      });

      renderWithCurrency();

      expect(
        await screen.findByRole("cell", { name: "Increase €60" }),
      ).not.toBeNull();
      expect(screen.queryByRole("alert")).toBeNull();
      expect(urls(fetchMock)).toEqual([
        "/api/category-changes?currency=XYZ",
        "/api/category-changes",
      ]);
      expect(localStorage.getItem("spendwise.currency")).toBeNull();
      expect(screen.getByTestId("selected").textContent).toBe("none");
    });

    it("still shows an invalid-currency error when no currency was chosen, instead of asking again", async () => {
      const fetchMock = mockApi({
        "/api/category-changes": [
          {
            status: 400,
            body: { code: "invalid-currency", message: "Unsupported currency" },
          },
        ],
      });

      renderWithCurrency();

      expect((await screen.findByRole("alert")).textContent).toBe(
        "Unsupported currency",
      );
      expect(urls(fetchMock)).toHaveLength(1);
    });

    it("keeps the chosen currency when the user retries after an error", async () => {
      localStorage.setItem("spendwise.currency", "USD");
      const fetchMock = mockApi({
        "/api/category-changes?currency=USD": [
          {
            status: 500,
            body: { code: "server-error", message: "Something went wrong" },
          },
          inCurrency("USD"),
        ],
      });
      renderWithCurrency();
      await screen.findByRole("alert");

      await userEvent.click(screen.getByRole("button", { name: /retry/i }));

      expect(
        await screen.findByRole("cell", { name: "Increase $60" }),
      ).not.toBeNull();
      expect(urls(fetchMock)).toEqual([
        "/api/category-changes?currency=USD",
        "/api/category-changes?currency=USD",
      ]);
    });
  });
});
