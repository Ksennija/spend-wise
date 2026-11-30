import { useEffect, useState } from "react";
import {
  getCategoryChanges,
  type CategoryChanges as CategoryChangesData,
} from "../api/categoryChanges";
import CategoryChanges from "../components/CategoryChanges/CategoryChanges";
import ErrorMessage from "../components/ErrorMessage/ErrorMessage";
import InsightsSummary from "../components/InsightsSummary/InsightsSummary";
import Loading from "../components/Loading/Loading";
import Message from "../components/Message/Message";
import PageHeader from "../components/PageHeader/PageHeader";
import Pill from "../components/Pill/Pill";
import RatesNotice from "../components/RatesNotice/RatesNotice";
import { useCurrency } from "../hooks/useCurrency";
import { useCurrencySync } from "../hooks/useCurrencySync";
import { formatMonth } from "../lib/months";

type View =
  | { status: "loading" }
  | { status: "ready"; data: CategoryChangesData }
  | { status: "error"; code: string; message: string };

const RATES_UNAVAILABLE_MESSAGE =
  "Exchange rates are currently unavailable. Try again in a moment.";

export default function InsightsPage() {
  const { selected } = useCurrency();
  const [attempt, setAttempt] = useState(0);
  // The answer is kept with the request it belongs to. When the user retries or chooses another
  // currency, the request changes, and until its answer arrives the page shows "Loading…".
  const [answer, setAnswer] = useState<{ request: string; view: View } | null>(
    null
  );
  const request = `${attempt}:${selected ?? ""}`;
  const view: View =
    answer?.request === request ? answer.view : { status: "loading" };

  // Only the user's own choice goes to the server. Without one the server picks the currency.
  useEffect(() => {
    let cancelled = false;
    getCategoryChanges(selected).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setAnswer({
          request,
          view: { status: "ready", data: result.categoryChanges },
        });
      } else {
        const message =
          result.code === "rates-unavailable"
            ? RATES_UNAVAILABLE_MESSAGE
            : result.message;
        setAnswer({
          request,
          view: { status: "error", code: result.code, message },
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [request, selected]);

  // The currency the server used is shown in the dropdown. A saved currency the server does not
  // know is forgotten and the page waits (rejectedCurrency) instead of showing an error. The page
  // asks again by itself when the choice changes (its request changes), so there is no onChange.
  const { rejected: rejectedCurrency } = useCurrencySync({
    used: view.status === "ready" ? view.data.currency : undefined,
    failure: view.status === "error" ? view.code : undefined,
  });

  function retry() {
    setAttempt((n) => n + 1);
  }

  return (
    <div>
      <PageHeader
        title="Insights"
        subtitle="What changed in your spending this month"
      >
        {view.status === "ready" && <Pill>{formatMonth(view.data.month)}</Pill>}
      </PageHeader>

      {(view.status === "loading" || rejectedCurrency) && <Loading />}

      {view.status === "error" && !rejectedCurrency && (
        <ErrorMessage message={view.message} onRetry={retry} />
      )}

      {view.status === "ready" && view.data.ratesApproximate && <RatesNotice />}

      {view.status === "ready" && (
        <RatesNotice variant="unconverted" count={view.data.unconvertedCount} />
      )}

      {view.status === "ready" && view.data.hasTransactions && (
        <InsightsSummary month={view.data.month} currency={view.data.currency} />
      )}

      {view.status === "ready" && !view.data.hasTransactions && (
        <Message>No transactions yet this month.</Message>
      )}

      {view.status === "ready" &&
        view.data.hasTransactions &&
        view.data.changes.length === 0 && (
          <Message>
            No spending changes compared to the same days last month.
          </Message>
        )}

      {view.status === "ready" &&
        view.data.hasTransactions &&
        view.data.changes.length > 0 && (
          <CategoryChanges
            changes={view.data.changes}
            currency={view.data.currency}
          />
        )}
    </div>
  );
}
