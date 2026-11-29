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

  describe("unconverted", () => {
    it("says that 1 transaction in a currency we can't convert is not included", () => {
      render(<RatesNotice variant="unconverted" count={1} />);

      expect(screen.getByRole("note").textContent).toBe(
        "1 transaction in a currency we can't convert is not included."
      );
    });

    it("uses the plural for more than one transaction", () => {
      render(<RatesNotice variant="unconverted" count={3} />);

      expect(screen.getByRole("note").textContent).toBe(
        "3 transactions in currencies we can't convert are not included."
      );
    });

    it("says nothing when there are none, so a page need not check first", () => {
      const { container } = render(<RatesNotice variant="unconverted" count={0} />);

      expect(screen.queryByRole("note")).toBeNull();
      expect(container.textContent).toBe("");
    });

    it("is a note, not a status", () => {
      render(<RatesNotice variant="unconverted" count={2} />);

      expect(screen.queryByRole("status")).toBeNull();
    });

    it("can show together with the older-rate note", () => {
      render(
        <>
          <RatesNotice />
          <RatesNotice variant="unconverted" count={1} />
        </>
      );

      expect(screen.getAllByRole("note")).toHaveLength(2);
    });
  });
});
