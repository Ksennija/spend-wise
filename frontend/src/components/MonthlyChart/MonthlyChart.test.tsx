import { jest } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import MonthlyChart from "./MonthlyChart";

function mockMonthly(months: { month: string; spendingCents: number }[]) {
  globalThis.fetch = jest.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      code: "monthly-spending",
      month: months[months.length - 1].month,
      currency: "EUR",
      months,
    }),
  })) as unknown as typeof fetch;
}

describe("MonthlyChart", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("draws a column for each month, as high as its spending compared with the largest, and nothing negative", async () => {
    mockMonthly([
      { month: "2026-07", spendingCents: 5000 },
      { month: "2026-08", spendingCents: -300 },
      { month: "2026-09", spendingCents: 10000 },
    ]);

    const { container } = render(
      <MonthlyChart month="2026-09" currency="EUR" />
    );

    await screen.findByRole("img");
    const heights = [...container.querySelectorAll("rect")].map((rect) =>
      rect.getAttribute("height")
    );
    expect(heights).toEqual(["50", "0", "100"]);
  });

  it("shows nothing while it loads", () => {
    mockMonthly([{ month: "2026-09", spendingCents: 100 }]);

    const { container } = render(
      <MonthlyChart month="2026-09" currency="EUR" />
    );

    expect(container.textContent).toBe("");
  });
});
