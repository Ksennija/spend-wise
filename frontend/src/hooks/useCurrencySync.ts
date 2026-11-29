import { useEffect, useRef } from "react";
import { useCurrency } from "./useCurrency";

type CurrencySyncOptions = {
  // The currency the server used for the data on screen. Leave it undefined while there is none.
  used: string | undefined;
  // The error code of the request that failed, if the last one did.
  failure: string | undefined;
  // Called when the user's choice changes (or is forgotten), after the first render. A page that
  // loads its data again by itself leaves it out.
  onChange?: () => void;
};

// Keeps a page that shows converted amounts and the shared currency choice in step. Call it after
// the page has its data. The page itself asks the server with `selected` from `useCurrency`.
//
// - The currency the server used is reported, so the dropdown shows it until the user chooses one.
// - A saved currency the server does not know (`invalid-currency`) is forgotten. `rejected` is true
//   until then, so the page waits instead of showing an error. An `invalid-currency` answer when
//   no currency was chosen is a real error and is left alone.
// - `onChange` runs when the choice changes, which is when the page loads its data again.
export function useCurrencySync({ used, failure, onChange }: CurrencySyncOptions): {
  rejected: boolean;
} {
  const { selected, report, forget } = useCurrency();

  useEffect(() => {
    if (used) report(used);
  }, [used, report]);

  const rejected = failure === "invalid-currency" && selected !== undefined;
  useEffect(() => {
    if (rejected) forget();
  }, [rejected, forget]);

  // The newest onChange is kept in a ref, so a page can pass a new function on every render without
  // the effect below running again. This effect comes first, so the newest one is used.
  const latestOnChange = useRef(onChange);
  useEffect(() => {
    latestOnChange.current = onChange;
  });

  const changedFrom = useRef(selected);
  useEffect(() => {
    if (changedFrom.current === selected) return;
    changedFrom.current = selected;
    latestOnChange.current?.();
  }, [selected]);

  return { rejected };
}
