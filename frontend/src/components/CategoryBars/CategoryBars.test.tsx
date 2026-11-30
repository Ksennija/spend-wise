import { render, screen, within } from "@testing-library/react";
import CategoryBars from "./CategoryBars";

const spending = (category: string, percent: number) => ({
  category,
  spendingCents: percent * 100,
  percent,
});

describe("CategoryBars", () => {
  it("shows a bar and the share for each category, under the heading", () => {
    render(
      <CategoryBars
        categories={[spending("housing", 46.1), spending("groceries", 17.4)]}
      />,
    );

    expect(
      screen.getByRole("region", { name: "Where your money goes" }),
    ).not.toBeNull();
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText("Housing")).not.toBeNull();
    expect(within(items[0]).getByText("46%")).not.toBeNull();
    expect(within(items[1]).getByText("Groceries")).not.toBeNull();
    expect(
      screen
        .getByRole("progressbar", { name: "Housing, share of spending" })
        .getAttribute("value"),
    ).toBe("46.1");
  });

  it("shows the four largest and puts the rest, with 'other', into one Other bar", () => {
    render(
      <CategoryBars
        categories={[
          spending("housing", 40),
          spending("other", 20),
          spending("groceries", 15),
          spending("shopping", 10),
          spending("transport", 8),
          spending("fees", 4),
          spending("health", 3),
        ]}
      />,
    );

    expect(
      screen.getAllByRole("listitem").map((item) => item.textContent),
    ).toEqual([
      "Housing40%",
      "Groceries15%",
      "Shopping10%",
      "Transport8%",
      "Other27%",
    ]);
  });

  it("has no Other bar when everything fits in the four", () => {
    render(
      <CategoryBars
        categories={[spending("housing", 60), spending("fees", 40)]}
      />,
    );

    expect(screen.queryByText("Other")).toBeNull();
  });

  it("says so when there is no spending", () => {
    render(<CategoryBars categories={[]} />);

    expect(screen.getByText("No spending this month.")).not.toBeNull();
    expect(screen.queryByRole("list")).toBeNull();
  });
});
