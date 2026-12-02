import { useEffect, useState } from "react";
import { getYearlyHistory, type YearlyHistory } from "../api/yearlyHistory";
import ErrorMessage from "../components/ErrorMessage/ErrorMessage";
import HistorySummary from "../components/HistorySummary/HistorySummary";
import IncomeExpenseChart from "../components/IncomeExpenseChart/IncomeExpenseChart";
import Loading from "../components/Loading/Loading";
import Message from "../components/Message/Message";
import MonthlyBreakdown from "../components/MonthlyBreakdown/MonthlyBreakdown";
import PageHeader from "../components/PageHeader/PageHeader";
import RatesNotice from "../components/RatesNotice/RatesNotice";
import SavingsRate from "../components/SavingsRate/SavingsRate";
import YearSelect from "../components/YearSelect/YearSelect";
import { useCurrency } from "../hooks/useCurrency";
import { useCurrencySync } from "../hooks/useCurrencySync";
import styles from "./HistoryPage.module.scss";

type View =
  | { status: "loading" }
  | { status: "ready"; history: YearlyHistory }
  | { status: "error"; code: string; message: string };

const RATES_UNAVAILABLE_MESSAGE =
  "Exchange rates are currently unavailable. Try again in a moment.";

// The History page of frontend/design/history.html: one year of income, spending and savings.
export default function HistoryPage() {
  const { selected } = useCurrency();
  const [attempt, setAttempt] = useState(0);
  // Without a choice the server shows the year of the latest transaction.
  const [chosenYear, setChosenYear] = useState<number | undefined>();
  // The answer is kept with the request it belongs to. When the user retries, or chooses another
  // year or currency, the request changes, and until its answer arrives the page shows "Loading…".
  const [answer, setAnswer] = useState<{ request: string; view: View } | null>(
    null,
  );
  const request = `${attempt}:${selected ?? ""}:${chosenYear ?? ""}`;
  const view: View =
    answer?.request === request ? answer.view : { status: "loading" };

  // Only the user's own choices go to the server. Without them the server picks.
  useEffect(() => {
    let cancelled = false;
    getYearlyHistory(chosenYear, selected).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setAnswer({
          request,
          view: { status: "ready", history: result.history },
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
  }, [request, chosenYear, selected]);

  // The currency the server used is shown in the dropdown. A saved currency the server does not
  // know is forgotten and the page waits (rejectedCurrency) instead of showing an error.
  const { rejected: rejectedCurrency } = useCurrencySync({
    used: view.status === "ready" ? view.history.currency : undefined,
    failure: view.status === "error" ? view.code : undefined,
  });

  const history = view.status === "ready" ? view.history : null;
  const hasTransactions = history !== null && history.years.length > 0;

  return (
    <div>
      <PageHeader
        title="Spending history"
        subtitle="See how your income, expenses and savings change over time."
      >
        {history && hasTransactions && (
          <YearSelect
            years={history.years}
            current={history.year}
            onSelect={setChosenYear}
          />
        )}
      </PageHeader>

      {(view.status === "loading" || rejectedCurrency) && <Loading />}

      {view.status === "error" && !rejectedCurrency && (
        <ErrorMessage
          message={view.message}
          onRetry={() => setAttempt((n) => n + 1)}
        />
      )}

      {history && history.ratesApproximate && <RatesNotice />}

      {history && (
        <RatesNotice variant="unconverted" count={history.unconvertedCount} />
      )}

      {history && !hasTransactions && <Message>No transactions yet.</Message>}

      {history && hasTransactions && (
        <>
          <HistorySummary history={history} />
          <div className={styles.pair}>
            <IncomeExpenseChart
              months={history.months}
              currency={history.currency}
            />
            <SavingsRate
              ratePercent={history.savingsRatePercent}
              bestMonth={history.bestMonth}
            />
          </div>
          <MonthlyBreakdown
            months={history.months}
            currency={history.currency}
          />
        </>
      )}
    </div>
  );
}
