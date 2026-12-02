import { render, screen } from "@testing-library/react";
import type { MonthHistory } from "../../api/yearlyHistory";
import { formatMoney } from "../../lib/money";
import IncomeExpenseChart from "./IncomeExpenseChart";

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

const YEAR = [
  month("2026-01", 100000, 50000),
  month("2026-02", 0, 0),
  month("2026-03", 50000, 100000),
];

describe("IncomeExpenseChart", () => {
  it("is a card named after its heading, with a legend and the month names", () => {
    render(<IncomeExpenseChart months={YEAR} currency="EUR" />);

    expect(
      screen.getByRole("region", { name: "Income vs. expenses" }),
    ).not.toBeNull();
    expect(screen.getByText("Income")).not.toBeNull();
    expect(screen.getByText("Expenses")).not.toBeNull();
    expect(screen.getByText("Jan")).not.toBeNull();
    expect(screen.getByText("Mar")).not.toBeNull();
  });

  it("draws two bars for each month, as high as their amount compared with the largest", () => {
    const { container } = render(
      <IncomeExpenseChart months={YEAR} currency="EUR" />,
    );

    const heights = [...container.querySelectorAll("rect")].map((rect) =>
      rect.getAttribute("height"),
    );
    expect(heights).toEqual(["100", "50", "0", "0", "50", "100"]);
  });

  it("lists the amounts of the months that have any in the label of the drawing", () => {
    render(<IncomeExpenseChart months={YEAR} currency="EUR" />);

    const label = screen.getByRole("img").getAttribute("aria-label");
    expect(label).toContain(
      `Jan income ${formatMoney(100000, "EUR")}, expenses ${formatMoney(50000, "EUR")}`,
    );
    expect(label).toContain("Mar income");
    expect(label).not.toContain("Feb");
  });

  it("draws no negative bar, for a month whose refunds are higher than its purchases", () => {
    const { container } = render(
      <IncomeExpenseChart
        months={[month("2026-01", 1000, -300)]}
        currency="EUR"
      />,
    );

    const heights = [...container.querySelectorAll("rect")].map((rect) =>
      rect.getAttribute("height"),
    );
    expect(heights).toEqual(["100", "0"]);
  });

  it("says so, and draws nothing, when there is no income or spending", () => {
    render(
      <IncomeExpenseChart months={[month("2026-01", 0, 0)]} currency="EUR" />,
    );

    expect(
      screen.getByText("No income or spending in this year."),
    ).not.toBeNull();
    expect(screen.queryByRole("img")).toBeNull();
  });
});
