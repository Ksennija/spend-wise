import { render, screen } from "@testing-library/react";
import StatGrid from "./StatGrid";

describe("StatGrid", () => {
  it("shows the cards it is given", () => {
    render(
      <StatGrid>
        <p>Money in</p>
        <p>Money out</p>
        <p>Net</p>
      </StatGrid>,
    );

    expect(screen.getByText("Money in")).not.toBeNull();
    expect(screen.getByText("Money out")).not.toBeNull();
    expect(screen.getByText("Net")).not.toBeNull();
  });

  it("keeps a class the page gives it", () => {
    render(
      <StatGrid className="placed">
        <p>Money in</p>
      </StatGrid>,
    );

    expect(screen.getByText("Money in").parentElement?.classList.contains("placed")).toBe(true);
  });

  it("adds no role, heading or interactive element of its own", () => {
    render(
      <StatGrid>
        <p>Money in</p>
      </StatGrid>,
    );

    expect(screen.queryByRole("region")).toBeNull();
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
