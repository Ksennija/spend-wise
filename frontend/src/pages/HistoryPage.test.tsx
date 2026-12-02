import { jest } from "@jest/globals";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import HistoryPage from "./HistoryPage";

const HISTORY = {
  code: "yearly-history",
  year: 2026,
  years: [2026, 2025],
  currency: "EUR",
  months: [
    {
      month: "2026-01",
      incomeCents: 100000,
      spendingCents: 40000,
      netCents: 60000,
    },
  ],
  totals: { incomeCents: 100000, spendingCents: 40000, netCents: 60000 },
  previousTotals: { incomeCents: 80000, spendingCents: 50000, netCents: 30000 },
  change: { incomePercent: 25, spendingPercent: -20 },
  savingsRatePercent: 60,
  bestMonth: { month: "2026-01", savingsRatePercent: 60 },
  ratesApproximate: false,
  unconvertedCount: 0,
};

type Answer = { status: number; body: unknown };

// Every request is answered by the next queued answer. The URLs are kept for the tests to read.
function mockApi(...answers: Answer[]) {
  const queue = [...answers];
  const fetchMock = jest.fn(async (_url: string) => {
    const answer = queue.shift();
    if (!answer) throw new Error("Unexpected request");
    return {
      ok: answer.status < 400,
      status: answer.status,
      json: async () => answer.body,
    };
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

function renderPage() {
  return render(
    <MemoryRouter>
      <HistoryPage />
    </MemoryRouter>,
  );
}

describe("HistoryPage", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("shows Loading… first, then the heading, the cards and the savings rate", async () => {
    mockApi({ status: 200, body: HISTORY });

    renderPage();

    expect(screen.getByRole("status").textContent).toMatch(/loading/i);
    const income = await screen.findByRole("article", { name: "Total income" });
    expect(
      screen.getByRole("heading", { level: 1, name: "Spending history" }),
    ).not.toBeNull();
    expect(within(income).getByText("↑ 25.0% vs 2025")).not.toBeNull();
    expect(screen.getByRole("region", { name: "Savings rate" })).not.toBeNull();
    expect(
      screen.getByRole("region", { name: "Income vs. expenses" }),
    ).not.toBeNull();
    expect(
      screen.getByRole("region", { name: "Monthly breakdown" }),
    ).not.toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("asks without a year first, and for the chosen year after the user picks one", async () => {
    const fetchMock = mockApi(
      { status: 200, body: HISTORY },
      { status: 200, body: { ...HISTORY, year: 2025 } },
    );

    renderPage();
    await userEvent.selectOptions(await screen.findByLabelText("Year"), "2025");

    expect(
      await screen.findByRole("region", { name: "Savings rate" }),
    ).not.toBeNull();
    expect(fetchMock).toHaveBeenNthCalledWith(1, "/api/yearly-history");
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/yearly-history?year=2025",
    );
    expect((screen.getByLabelText("Year") as HTMLSelectElement).value).toBe(
      "2025",
    );
  });

  it("shows only 'No transactions yet.' when the user has none", async () => {
    mockApi({
      status: 200,
      body: {
        ...HISTORY,
        years: [],
        totals: { incomeCents: 0, spendingCents: 0, netCents: 0 },
      },
    });

    renderPage();

    expect(await screen.findByText("No transactions yet.")).not.toBeNull();
    expect(screen.queryByLabelText("Year")).toBeNull();
    expect(screen.queryByRole("article")).toBeNull();
  });

  it("shows an alert with Retry after an error, and the page after a successful retry", async () => {
    mockApi(
      {
        status: 500,
        body: { code: "server-error", message: "Something went wrong" },
      },
      { status: 200, body: HISTORY },
    );

    renderPage();
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Something went wrong",
    );
    await userEvent.click(screen.getByRole("button", { name: /retry/i }));

    expect(
      await screen.findByRole("region", { name: "Savings rate" }),
    ).not.toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("explains that exchange rates are unavailable", async () => {
    mockApi({
      status: 502,
      body: {
        code: "rates-unavailable",
        message: "Exchange rates are currently unavailable",
      },
    });

    renderPage();

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Exchange rates are currently unavailable. Try again in a moment.",
    );
  });

  it("tells the user when amounts use an older rate or some transactions are left out", async () => {
    mockApi({
      status: 200,
      body: { ...HISTORY, ratesApproximate: true, unconvertedCount: 2 },
    });

    renderPage();

    expect(await screen.findByText(/older exchange rate/)).not.toBeNull();
    expect(
      screen.getByText(/2 transactions in currencies we can't convert/),
    ).not.toBeNull();
  });
});
