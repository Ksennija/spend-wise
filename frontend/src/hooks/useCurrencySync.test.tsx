import { jest } from "@jest/globals";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { CurrencyProvider } from "../context/CurrencyProvider";
import { useCurrency } from "./useCurrency";
import { useCurrencySync } from "./useCurrencySync";

type Props = Parameters<typeof useCurrencySync>[0];

function wrapper({ children }: { children: ReactNode }) {
  return <CurrencyProvider>{children}</CurrencyProvider>;
}

// The hook and the shared choice together, as a page sees them. `rejectedHistory` has the value of
// `rejected` on every render, because the effects run before the first look at the result.
function setup(initialProps: Props) {
  const rejectedHistory: boolean[] = [];
  const hook = renderHook(
    (props: Props) => {
      const sync = useCurrencySync(props);
      rejectedHistory.push(sync.rejected);
      return { sync, currency: useCurrency() };
    },
    { wrapper, initialProps }
  );
  return { ...hook, rejectedHistory };
}

const NOTHING: Props = { used: undefined, failure: undefined };

describe("useCurrencySync", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe("the currency the server used", () => {
    it("reports it, so the dropdown shows it", () => {
      const { result } = setup({ ...NOTHING, used: "EUR" });

      expect(result.current.currency.current).toBe("EUR");
      expect(result.current.currency.selected).toBeUndefined();
    });

    it("reports nothing while there is none", () => {
      const { result } = setup(NOTHING);

      expect(result.current.currency.current).toBeUndefined();
    });

    it("reports the new one when it changes", () => {
      const { result, rerender } = setup({ ...NOTHING, used: "EUR" });

      rerender({ ...NOTHING, used: "USD" });

      expect(result.current.currency.current).toBe("USD");
    });

    it("does not override the user's own choice in the dropdown", () => {
      localStorage.setItem("spendwise.currency", "GBP");

      const { result } = setup({ ...NOTHING, used: "EUR" });

      expect(result.current.currency.reported).toBe("EUR");
      expect(result.current.currency.current).toBe("GBP");
    });
  });

  describe("a saved currency the server rejects", () => {
    it("forgets the choice and says the page should wait until then", async () => {
      localStorage.setItem("spendwise.currency", "XYZ");

      const { result, rejectedHistory } = setup({ ...NOTHING, failure: "invalid-currency" });

      expect(rejectedHistory[0]).toBe(true);
      await waitFor(() => expect(result.current.currency.selected).toBeUndefined());
      expect(localStorage.getItem("spendwise.currency")).toBeNull();
      expect(result.current.sync.rejected).toBe(false);
    });

    it("leaves an invalid-currency error alone when no currency was chosen", () => {
      const { result } = setup({ ...NOTHING, failure: "invalid-currency" });

      expect(result.current.sync.rejected).toBe(false);
    });

    it("leaves other errors alone, and keeps the choice", () => {
      localStorage.setItem("spendwise.currency", "USD");

      const { result } = setup({ ...NOTHING, failure: "server-error" });

      expect(result.current.sync.rejected).toBe(false);
      expect(result.current.currency.selected).toBe("USD");
      expect(localStorage.getItem("spendwise.currency")).toBe("USD");
    });

    it("is not rejected when there is no failure", () => {
      localStorage.setItem("spendwise.currency", "USD");

      const { result } = setup(NOTHING);

      expect(result.current.sync.rejected).toBe(false);
      expect(result.current.currency.selected).toBe("USD");
    });
  });

  describe("onChange", () => {
    it("is not called on the first render", () => {
      const onChange = jest.fn();

      setup({ ...NOTHING, onChange });

      expect(onChange).not.toHaveBeenCalled();
    });

    it("is called when the user chooses another currency", () => {
      const onChange = jest.fn();
      const { result } = setup({ ...NOTHING, onChange });

      act(() => result.current.currency.choose("GBP"));

      expect(onChange).toHaveBeenCalledTimes(1);
    });

    it("is not called again when the same currency is chosen again", () => {
      const onChange = jest.fn();
      const { result } = setup({ ...NOTHING, onChange });

      act(() => result.current.currency.choose("GBP"));
      act(() => result.current.currency.choose("GBP"));

      expect(onChange).toHaveBeenCalledTimes(1);
    });

    it("is called when the choice is forgotten, which is when the page asks again without it", async () => {
      localStorage.setItem("spendwise.currency", "XYZ");
      const onChange = jest.fn();

      setup({ used: undefined, failure: "invalid-currency", onChange });

      await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    });

    it("uses the newest function the page passed", () => {
      const first = jest.fn();
      const second = jest.fn();
      const { result, rerender } = setup({ ...NOTHING, onChange: first });

      rerender({ ...NOTHING, onChange: second });
      act(() => result.current.currency.choose("GBP"));

      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledTimes(1);
    });

    it("does not run again just because the page passes a new function on each render", () => {
      const onChange = jest.fn();
      const { rerender } = setup({ ...NOTHING, onChange: () => onChange() });

      rerender({ ...NOTHING, onChange: () => onChange() });
      rerender({ ...NOTHING, onChange: () => onChange() });

      expect(onChange).not.toHaveBeenCalled();
    });

    it("is optional", () => {
      const { result } = setup(NOTHING);

      expect(() => act(() => result.current.currency.choose("GBP"))).not.toThrow();
    });
  });
});
