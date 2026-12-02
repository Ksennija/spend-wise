import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { MonthHistory } from "../../api/yearlyHistory";
import MonthlyBreakdown from "./MonthlyBreakdown";

function month(
  m: string,
  incomeCents: number,
  spendingCents: number,
): MonthHistory {
  return {
    month: m,
    incomeCents,
    spendingCents,
    netCents: incomeCents - spendingCents,
  };
}

function renderTable(months: MonthHistory[]) {
  return render(
    <MemoryRouter>
      <MonthlyBreakdown months={months} currency="EUR" />
    </MemoryRouter>,
  );
}

function row(name: string) {
  return screen.getByRole("row", { name: new RegExp(`^${name}`) });
}

describe("MonthlyBreakdown", () => {
  it("is a card named after its heading, with a table of labelled columns", () => {
    renderTable([month("2026-01", 360000, 248000)]);

    expect(
      screen.getByRole("region", { name: "Monthly breakdown" }),
    ).not.toBeNull();
    const headers = screen
      .getAllByRole("columnheader")
      .map((h) => h.textContent);
    expect(headers).toEqual([
      "Month",
      "Income",
      "Expenses",
      "Saved",
      "Savings rate",
      "Transactions",
    ]);
  });

  it("shows the income, expenses, saved amount and savings rate of a month in whole units", () => {
    renderTable([month("2026-01", 360000, 248000)]);

    const cells = within(row("January")).getAllByRole("cell");
    expect(cells[0].textContent).toBe("€3,600");
    expect(cells[1].textContent).toBe("€2,480");
    expect(cells[2].textContent).toBe("€1,120");
    expect(cells[3].textContent).toBe("31%"); // 112000 / 360000
  });

  it("leaves out a month without income or spending", () => {
    renderTable([
      month("2026-01", 100, 50),
      month("2026-02", 0, 0),
      month("2026-03", 100, 50),
    ]);

    expect(screen.queryByRole("row", { name: /^February/ })).toBeNull();
    expect(screen.getAllByRole("row")).toHaveLength(3); // the header and two months
  });

  it("shows a loss with its minus sign and a dash for the rate of a month without income", () => {
    renderTable([month("2026-04", 100000, 150000), month("2026-05", 0, 20000)]);

    const loss = within(row("April")).getAllByRole("cell");
    expect(loss[2].textContent).toBe("-€500");
    expect(loss[3].textContent).toBe("-50%");
    expect(within(row("May")).getAllByRole("cell")[3].textContent).toBe("—");
  });

  it("links each month to the transactions, named after the month", () => {
    renderTable([month("2026-01", 100, 50)]);

    const link = screen.getByRole("link", {
      name: "View transactions for January",
    });
    expect(link.getAttribute("href")).toBe("/transactions");
    expect(link.textContent).toBe("View transactions ↗");
  });

  it("says so, and draws no table, when the year has no income or spending", () => {
    renderTable([month("2026-01", 0, 0)]);

    expect(
      screen.getByText("No income or spending in this year."),
    ).not.toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });
});
