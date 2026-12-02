import { render, screen, within } from "@testing-library/react";
import type { YearlyHistory } from "../../api/yearlyHistory";
import { formatMoney } from "../../lib/money";
import HistorySummary from "./HistorySummary";

const HISTORY: YearlyHistory = {
  year: 2026,
  years: [2026, 2025],
  currency: "EUR",
  months: [],
  totals: { incomeCents: 4280000, spendingCents: 2914000, netCents: 1366000 },
  previousTotals: {
    incomeCents: 3950000,
    spendingCents: 2824000,
    netCents: 1126000,
  },
  change: { incomePercent: 8.4, spendingPercent: 3.2 },
  savingsRatePercent: 32,
  bestMonth: null,
  ratesApproximate: false,
  unconvertedCount: 0,
};

function card(name: string) {
  return screen.getByRole("article", { name });
}

describe("HistorySummary", () => {
  it("shows the income, the expenses and the net savings of the year", () => {
    render(<HistorySummary history={HISTORY} />);

    expect(
      within(card("Total income")).getByText(formatMoney(4280000, "EUR")),
    ).not.toBeNull();
    expect(
      within(card("Total expenses")).getByText(formatMoney(2914000, "EUR")),
    ).not.toBeNull();
    expect(
      within(card("Net savings")).getByText(formatMoney(1366000, "EUR")),
    ).not.toBeNull();
  });

  it("says how income and expenses moved against the year before", () => {
    render(<HistorySummary history={HISTORY} />);

    expect(
      within(card("Total income")).getByText("↑ 8.4% vs 2025"),
    ).not.toBeNull();
    expect(
      within(card("Total expenses")).getByText("↑ 3.2% vs 2025"),
    ).not.toBeNull();
  });

  it("says how much of the income was saved", () => {
    render(<HistorySummary history={HISTORY} />);

    expect(
      within(card("Net savings")).getByText("32% of your income saved"),
    ).not.toBeNull();
  });

  it("shows a fall with a down arrow and no change in words", () => {
    render(
      <HistorySummary
        history={{
          ...HISTORY,
          change: { incomePercent: -2, spendingPercent: 0 },
        }}
      />,
    );

    expect(
      within(card("Total income")).getByText("↓ 2.0% vs 2025"),
    ).not.toBeNull();
    expect(
      within(card("Total expenses")).getByText("no change vs 2025"),
    ).not.toBeNull();
  });

  it("says that the year before has nothing to compare with", () => {
    render(
      <HistorySummary
        history={{
          ...HISTORY,
          change: { incomePercent: null, spendingPercent: null },
        }}
      />,
    );

    expect(
      within(card("Total income")).getByText("no income in 2025"),
    ).not.toBeNull();
    expect(
      within(card("Total expenses")).getByText("no spending in 2025"),
    ).not.toBeNull();
  });

  it("says so when more was spent than earned, and when there was no income", () => {
    const { rerender } = render(
      <HistorySummary
        history={{
          ...HISTORY,
          totals: {
            incomeCents: 100000,
            spendingCents: 150000,
            netCents: -50000,
          },
          savingsRatePercent: -50,
        }}
      />,
    );
    expect(
      within(card("Net savings")).getByText("you spent more than you earned"),
    ).not.toBeNull();
    expect(
      within(card("Net savings")).getByText(formatMoney(-50000, "EUR")),
    ).not.toBeNull();

    rerender(
      <HistorySummary
        history={{
          ...HISTORY,
          totals: { incomeCents: 0, spendingCents: 0, netCents: 0 },
          savingsRatePercent: null,
        }}
      />,
    );
    expect(
      within(card("Net savings")).getByText("no income this year"),
    ).not.toBeNull();
  });
});
