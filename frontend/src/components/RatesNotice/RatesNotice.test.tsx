import { render, screen } from "@testing-library/react";
import RatesNotice from "./RatesNotice";

describe("RatesNotice", () => {
  it("says some amounts use an older exchange rate by default", () => {
    render(<RatesNotice />);

    expect(screen.getByRole("note").textContent).toBe(
      "Some amounts use an older exchange rate because current rates are unavailable."
    );
  });

  it("says the totals are unavailable, and that the list is complete, for the unavailable variant", () => {
    render(<RatesNotice variant="unavailable" />);

    expect(screen.getByRole("note").textContent).toBe(
      "Totals are unavailable right now because exchange rates could not be loaded. Your transactions are all listed below."
    );
  });

  it("is a note, not a status, because the page already has Loading as its status", () => {
    render(<RatesNotice />);

    expect(screen.queryByRole("status")).toBeNull();
  });
});
