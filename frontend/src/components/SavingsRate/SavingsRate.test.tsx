import { render, screen } from "@testing-library/react";
import SavingsRate from "./SavingsRate";

describe("SavingsRate", () => {
  it("shows the rate, the target and the best month, under the heading", () => {
    render(
      <SavingsRate
        ratePercent={32}
        bestMonth={{ month: "2026-09", savingsRatePercent: 41 }}
      />,
    );

    expect(screen.getByRole("region", { name: "Savings rate" })).not.toBeNull();
    expect(screen.getByText("32%")).not.toBeNull();
    expect(screen.getByText("Target savings rate")).not.toBeNull();
    expect(screen.getByText("25%")).not.toBeNull();
    expect(screen.getByText("September · 41%")).not.toBeNull();
  });

  it("says how far above the target the rate is", () => {
    render(<SavingsRate ratePercent={32} bestMonth={null} />);

    expect(
      screen.getByText("7 percentage points above your target. Great work!"),
    ).not.toBeNull();
  });

  it("says how far below the target the rate is, with a singular point", () => {
    const { rerender } = render(
      <SavingsRate ratePercent={10} bestMonth={null} />,
    );
    expect(
      screen.getByText("15 percentage points below your target."),
    ).not.toBeNull();

    rerender(<SavingsRate ratePercent={24} bestMonth={null} />);
    expect(
      screen.getByText("1 percentage point below your target."),
    ).not.toBeNull();
  });

  it("says when the rate is on the target", () => {
    render(<SavingsRate ratePercent={25} bestMonth={null} />);

    expect(
      screen.getByText("Right on your target. Great work!"),
    ).not.toBeNull();
  });

  it("fills the bar in proportion to the rate, full at twice the target", () => {
    const { rerender } = render(
      <SavingsRate ratePercent={25} bestMonth={null} />,
    );
    const bar = () =>
      screen.getByRole("progressbar", {
        name: "Savings rate against the target",
      });
    expect(bar().getAttribute("value")).toBe("50");

    rerender(<SavingsRate ratePercent={80} bestMonth={null} />);
    expect(bar().getAttribute("value")).toBe("100");

    rerender(<SavingsRate ratePercent={-40} bestMonth={null} />);
    expect(bar().getAttribute("value")).toBe("0");
  });

  it("shows dashes and says so when there is no income", () => {
    render(<SavingsRate ratePercent={null} bestMonth={null} />);

    expect(
      screen.getByText("No income to work out a savings rate."),
    ).not.toBeNull();
    expect(screen.getAllByText("—")).toHaveLength(2); // the rate and the best month
  });
});
