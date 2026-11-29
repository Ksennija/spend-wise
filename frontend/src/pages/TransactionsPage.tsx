import { useState } from "react";
import { Link } from "react-router-dom";
import { getTransactions, type Transaction } from "../api/transactions";
import Card from "../components/Card/Card";
import CategoryFilter from "../components/CategoryFilter/CategoryFilter";
import ErrorMessage from "../components/ErrorMessage/ErrorMessage";
import Loading from "../components/Loading/Loading";
import Message from "../components/Message/Message";
import MonthNav from "../components/MonthNav/MonthNav";
import PageHeader from "../components/PageHeader/PageHeader";
import RatesNotice from "../components/RatesNotice/RatesNotice";
import SearchBox from "../components/SearchBox/SearchBox";
import StatCard from "../components/StatCard/StatCard";
import StatGrid from "../components/StatGrid/StatGrid";
import TransactionList from "../components/TransactionList/TransactionList";
import TransactionTabs, {
  type TransactionType,
} from "../components/TransactionTabs/TransactionTabs";
import {
  useMonthNavigation,
  type MonthResult,
} from "../hooks/useMonthNavigation";
import { useCurrency } from "../hooks/useCurrency";
import { useCurrencySync } from "../hooks/useCurrencySync";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { describeCategories } from "../lib/categories";
import { formatMoney, formatSignedMoney } from "../lib/money";
import { formatMonth } from "../lib/months";
import { totalTransactions } from "../lib/transactionTotals";
import styles from "./TransactionsPage.module.scss";

// How long the search waits after the last keystroke before it filters the list.
const SEARCH_DELAY_MS = 300;

type MonthTransactions = {
  month: string;
  currency: string | undefined; // the currency of the converted amounts
  ratesAvailable: boolean;
  ratesApproximate: boolean;
  unconvertedCount: number; // listed, but left out of the totals: their currency cannot be converted
  transactions: Transaction[];
};

async function fetchTransactions(
  month: string | undefined,
  currency: string | undefined
): Promise<MonthResult<MonthTransactions>> {
  const result = await getTransactions(month, currency);
  if (!result.ok) return result;
  return {
    ok: true,
    data: {
      month: result.month,
      currency: result.currency,
      ratesAvailable: result.ratesAvailable,
      ratesApproximate: result.ratesApproximate,
      unconvertedCount: result.unconvertedCount,
      transactions: result.transactions,
    },
  };
}

// The search ignores letter case and looks in the counterparty and in the details. The text is
// already trimmed; an empty text finds everything.
function matchesSearch(transaction: Transaction, searchText: string): boolean {
  if (searchText === "") return true;
  const needle = searchText.toLocaleLowerCase();
  return (
    transaction.counterparty.toLocaleLowerCase().includes(needle) ||
    transaction.details.toLocaleLowerCase().includes(needle)
  );
}

// Money in is income and money out is an expense. A transaction of zero is neither, so it only
// shows under All.
function matchesType(transaction: Transaction, type: TransactionType): boolean {
  if (type === "income") return transaction.amountCents > 0;
  if (type === "expense") return transaction.amountCents < 0;
  return true;
}

// A transaction stays when it is in one of the checked categories (all, when none is checked),
// matches the search and has the type of the selected tab. The order is the one the server sent.
function visibleTransactions(
  transactions: Transaction[],
  selectedCategories: string[],
  searchText: string,
  type: TransactionType
): Transaction[] {
  return transactions.filter(
    (t) =>
      (selectedCategories.length === 0 ||
        selectedCategories.includes(t.category)) &&
      matchesSearch(t, searchText) &&
      matchesType(t, type)
  );
}

const TYPE_NAMES: Record<TransactionType, string> = {
  all: "transactions",
  income: "income transactions",
  expense: "expense transactions",
};

function describeNoMatches(
  searchText: string,
  selectedCategories: string[],
  type: TransactionType,
  month: string
): string {
  const where =
    selectedCategories.length > 0
      ? `${describeCategories(selectedCategories)} in ${month}`
      : month;
  return searchText === ""
    ? `No ${TYPE_NAMES[type]} in ${where}.`
    : `No ${TYPE_NAMES[type]} match "${searchText}" in ${where}.`;
}

// "24 transactions" when everything is shown, "3 of 24 transactions" when the search, the
// categories or the tab narrow the list. The noun follows the total: "1 transaction".
function describeCount(shownCount: number, total: number): string {
  const noun = total === 1 ? "transaction" : "transactions";
  return shownCount === total
    ? `${total} ${noun}`
    : `${shownCount} of ${total} ${noun}`;
}

// "1 transaction", "5 transactions", "0 transactions".
function describeTransactions(count: number): string {
  return `${count} ${count === 1 ? "transaction" : "transactions"}`;
}

export default function TransactionsPage() {
  const { selected } = useCurrency();
  // Only the user's own choice goes to the server. Without one the server picks the currency.
  const { view, requested, latestMonth, load } = useMonthNavigation((month) =>
    fetchTransactions(month, selected)
  );
  // Category ids to show. Empty means all.
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  // What the user typed, and the trimmed text the list uses. The list follows the typing after a
  // short pause; clearing the box (or only spaces) shows everything at once.
  const [searchText, setSearchText] = useState("");
  // The selected tab: all, income or expenses.
  const [type, setType] = useState<TransactionType>("all");
  const appliedSearch = useDebouncedValue(
    searchText,
    SEARCH_DELAY_MS,
    (text) => text.trim() === ""
  ).trim();

  // The latest month always has a transaction, so an empty answer for it means there are none.
  const noTransactions =
    view.status === "ready" &&
    requested === undefined &&
    view.data.transactions.length === 0;

  const shown =
    !noTransactions && (view.status === "ready" || view.status === "loading")
      ? view.data
      : null;
  const busy = view.status === "loading";

  const visible =
    view.status === "ready"
      ? visibleTransactions(
          view.data.transactions,
          selectedCategories,
          appliedSearch,
          type
        )
      : [];
  const monthHasTransactions =
    view.status === "ready" && view.data.transactions.length > 0;

  // The cards add up the rows shown, so they follow the search, the categories and the tab. There is
  // nothing to add up while loading, for a month without transactions, when the server could not
  // convert the amounts, or when none of the month's transactions could be converted; then a note
  // says so, and the list is still complete. A transaction whose own currency cannot be converted
  // is left out of the cards and counted in a note, and the others still add up.
  const currency = view.status === "ready" ? view.data.currency : undefined;
  const ratesUnavailable =
    view.status === "ready" &&
    monthHasTransactions &&
    !view.data.ratesAvailable;
  const nothingConverts =
    view.status === "ready" &&
    monthHasTransactions &&
    view.data.transactions.every(
      (t) => typeof t.convertedAmountCents !== "number"
    );
  const totals =
    view.status === "ready" &&
    monthHasTransactions &&
    view.data.ratesAvailable &&
    !nothingConverts
      ? totalTransactions(visible)
      : null;
  const ratesApproximate =
    view.status === "ready" && view.data.ratesApproximate;

  // The currency the server used is shown in the dropdown. A saved currency the server does not
  // know is forgotten and the page waits (rejectedCurrency) instead of showing an error. Choosing
  // another currency loads the month on screen again; the search, the categories and the tab
  // belong to the page, so they stay.
  const { rejected: rejectedCurrency } = useCurrencySync({
    used: view.status === "ready" ? view.data.currency : undefined,
    failure: view.status === "error" ? view.code : undefined,
    onChange: () => load(requested),
  });

  return (
    <div>
      <PageHeader title="Transactions" subtitle="Manage and track your money">
        {shown && (
          <MonthNav
            month={shown.month}
            latestMonth={latestMonth}
            busy={busy}
            onSelect={load}
          />
        )}
      </PageHeader>

      {noTransactions && (
        <Message>
          No transactions yet. Import a CSV file on the{" "}
          <Link to="/overview">Overview page</Link>.
        </Message>
      )}

      {view.status === "error" && !rejectedCurrency && (
        <ErrorMessage message={view.message} onRetry={() => load(requested)} />
      )}

      {((view.status === "loading" && !shown) || rejectedCurrency) && (
        <Loading />
      )}

      {ratesUnavailable && <RatesNotice variant="unavailable" />}

      {totals && currency && ratesApproximate && <RatesNotice />}

      {view.status === "ready" && (
        <RatesNotice variant="unconverted" count={view.data.unconvertedCount} />
      )}

      {totals && currency && (
        <>
          <StatGrid className={styles.cards}>
            <StatCard
              label="Money in"
              value={formatMoney(totals.inCents, currency)}
              valueTone={totals.inCents > 0 ? "good" : undefined}
              change={describeTransactions(totals.inCount)}
            />
            <StatCard
              label="Money out"
              value={formatMoney(totals.outCents, currency)}
              change={describeTransactions(totals.outCount)}
            />
            <StatCard
              label="Net"
              value={formatSignedMoney(totals.netCents, currency)}
              valueTone={
                totals.netCents > 0
                  ? "good"
                  : totals.netCents < 0
                  ? "bad"
                  : undefined
              }
              change="Money in minus money out"
            />
          </StatGrid>
        </>
      )}

      {shown && (
        <Card
          title="All transactions"
          aside={
            monthHasTransactions ? (
              <span className={styles.count} aria-live="polite">
                {describeCount(visible.length, view.data.transactions.length)}
              </span>
            ) : undefined
          }
        >
          <div className={styles.tools}>
            <SearchBox
              value={searchText}
              onChange={setSearchText}
              label="Search transactions"
              placeholder="Search merchant or description…"
            />
            <CategoryFilter
              selected={selectedCategories}
              onChange={setSelectedCategories}
            />
          </div>

          <TransactionTabs value={type} onChange={setType} />

          {view.status === "loading" && <Loading inline />}

          {view.status === "ready" && view.data.transactions.length === 0 && (
            <p className={styles.note}>{`No transactions in ${formatMonth(
              view.data.month
            )}.`}</p>
          )}

          {monthHasTransactions && visible.length === 0 && (
            <p className={styles.note}>
              {describeNoMatches(
                appliedSearch,
                selectedCategories,
                type,
                formatMonth(view.data.month)
              )}
            </p>
          )}

          {visible.length > 0 && <TransactionList transactions={visible} />}
        </Card>
      )}
    </div>
  );
}
