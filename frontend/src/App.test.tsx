import { jest } from "@jest/globals";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { apiFetch } from "./api/http";
import App from "./App";
import { MemoryRouter } from "react-router-dom";

type MockResponse = { status: number; body: unknown };

// Routes fetch calls by "METHOD /path"; each route returns the next queued response.
function mockApi(routes: Record<string, MockResponse[]>) {
  const fetchMock = jest.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${url}`;
    const response = routes[key]?.shift();
    if (!response) throw new Error(`Unexpected request: ${key}`);
    return {
      ok: response.status < 400,
      status: response.status,
      json: async () => response.body,
    };
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

const NOT_LOGGED_IN = {
  status: 401,
  body: { code: "unauthenticated", message: "Not logged in" },
};
const LOGGED_IN_ME = { status: 200, body: { email: "user@example.com" } };
const COMPARISON = {
  status: 200,
  body: {
    code: "comparison",
    month: "2026-09",
    previousMonth: "2026-08",
    currency: "EUR",
    current: { spendingCents: 296000, incomeCents: 320000, netCents: 24000 },
    previous: { spendingCents: 259000, incomeCents: 310000, netCents: 51000 },
    change: {
      spendingCents: 37000,
      incomeCents: 10000,
      netCents: -27000,
      spendingPercent: null,
      incomePercent: null,
    },
  },
};

// The Overview also asks for the recent transactions of the month it shows.
const NO_RECENT_TRANSACTIONS = {
  status: 200,
  body: { code: "transactions", month: "2026-09", transactions: [] },
};

describe("App", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("shows the landing page at / and the error page at an unknown URL when signed out", async () => {
    mockApi({ "GET /api/me": [NOT_LOGGED_IN, NOT_LOGGED_IN] });

    const { unmount } = render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    );
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Understand your money. Make smarter decisions.",
      })
    ).not.toBeNull();
    unmount();

    render(
      <MemoryRouter initialEntries={["/xyz"]}>
        <App />
      </MemoryRouter>
    );
    expect(
      await screen.findByRole("heading", { level: 1, name: "Page not found" })
    ).not.toBeNull();
    expect(
      screen.getByRole("link", { name: "Go to the home page" }).getAttribute("href")
    ).toBe("/");
  });

  it("shows the landing page at / to a signed-in user, under the app navbar", async () => {
    mockApi({ "GET /api/me": [LOGGED_IN_ME] });

    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    );

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Understand your money. Make smarter decisions.",
      })
    ).not.toBeNull();
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Overview" })).not.toBeNull();
    expect(within(nav).getByRole("button", { name: "Sign out" })).not.toBeNull();
    expect(within(nav).queryByRole("link", { name: "About" })).toBeNull();
  });

  it("shows the login page when there is no active session", async () => {
    mockApi({ "GET /api/me": [NOT_LOGGED_IN] });

    render(
      <MemoryRouter initialEntries={["/signin"]}>
        <App />
      </MemoryRouter>
    );

    expect(
      await screen.findByRole("heading", { name: /sign in/i })
    ).not.toBeNull();
    expect(screen.queryByRole("button", { name: /sign out/i })).toBeNull();
  });

  it.each(["/signin", "/signup"])(
    "shows no navbar at %s, but shows it at / when signed out",
    async (path) => {
      mockApi({ "GET /api/me": [NOT_LOGGED_IN, NOT_LOGGED_IN] });

      const { unmount } = render(
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      );
      expect(
        await screen.findByRole("link", { name: "SpendWise" })
      ).not.toBeNull();
      expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
      unmount();

      render(
        <MemoryRouter initialEntries={["/"]}>
          <App />
        </MemoryRouter>
      );
      await screen.findByRole("heading", { level: 1 });
      expect(screen.getByRole("navigation", { name: "Main" })).not.toBeNull();
    }
  );

  it("shows the authenticated area when a session already exists, e.g. after a reload", async () => {
    mockApi({
      "GET /api/me": [LOGGED_IN_ME],
      "GET /api/comparison": [COMPARISON],
    });

    render(
      <MemoryRouter initialEntries={["/overview"]}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByText(/user@example\.com/)).not.toBeNull();
    expect(screen.getByRole("button", { name: /sign out/i })).not.toBeNull();
    expect(
      await screen.findByRole("heading", { name: "September 2026" })
    ).not.toBeNull();
    expect(
      screen.getByRole("button", { name: "Import transactions" })
    ).not.toBeNull();
    expect(screen.queryByRole("heading", { name: /sign in/i })).toBeNull();
  });

  it("shows the authenticated area after logging in", async () => {
    mockApi({
      "GET /api/me": [NOT_LOGGED_IN, LOGGED_IN_ME],
      "GET /api/comparison": [COMPARISON],
      "POST /api/login": [
        { status: 200, body: { code: "logged-in", message: "Logged in" } },
      ],
    });

    render(
      <MemoryRouter initialEntries={["/signin"]}>
        <App />
      </MemoryRouter>
    );
    const loginForm = (
      await screen.findByRole("heading", { name: /sign in/i })
    ).closest("form")!;
    await userEvent.type(
      within(loginForm).getByLabelText(/email/i),
      "user@example.com"
    );
    await userEvent.type(
      within(loginForm).getByLabelText(/password/i),
      "ValidPass123"
    );
    await userEvent.click(
      within(loginForm).getByRole("button", { name: /sign in/i })
    );

    expect(await screen.findByText(/user@example\.com/)).not.toBeNull();
  });

  it("returns to the login page after logging out", async () => {
    mockApi({
      "GET /api/me": [LOGGED_IN_ME],
      "GET /api/comparison": [COMPARISON],
      "POST /api/logout": [
        { status: 200, body: { code: "logged-out", message: "Logged out" } },
      ],
    });

    render(
      <MemoryRouter initialEntries={["/overview"]}>
        <App />
      </MemoryRouter>
    );
    await userEvent.click(
      await screen.findByRole("button", { name: /sign out/i })
    );

    expect(
      await screen.findByRole("heading", { name: /sign in/i })
    ).not.toBeNull();
    expect(screen.queryByText(/user@example\.com/)).toBeNull();
  });

  it("stays in the authenticated area and shows an error when logout fails", async () => {
    mockApi({
      "GET /api/me": [LOGGED_IN_ME],
      "GET /api/comparison": [COMPARISON],
      "GET /api/transactions?month=2026-09&convert=false": [NO_RECENT_TRANSACTIONS],
      "POST /api/logout": [
        {
          status: 500,
          body: { code: "server-error", message: "Something went wrong" },
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={["/overview"]}>
        <App />
      </MemoryRouter>
    );
    await userEvent.click(
      await screen.findByRole("button", { name: /sign out/i })
    );

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Something went wrong"
    );
    expect(screen.getByText(/user@example\.com/)).not.toBeNull();
  });

  it("tells the user on the sign in page that the account was created, and drops the message after signing in", async () => {
    mockApi({
      "GET /api/me": [NOT_LOGGED_IN, LOGGED_IN_ME],
      "POST /api/register": [{ status: 201, body: { code: "registered", message: "Registered" } }],
      "POST /api/login": [{ status: 200, body: { code: "logged-in", message: "Logged in" } }],
      "GET /api/comparison": [COMPARISON],
      "GET /api/transactions?month=2026-09&convert=false": [NO_RECENT_TRANSACTIONS],
    });
    render(
      <MemoryRouter initialEntries={["/signup"]}>
        <App />
      </MemoryRouter>
    );
    await userEvent.type(await screen.findByLabelText(/email/i), "new@example.com");
    await userEvent.type(screen.getByLabelText(/password/i), "ValidPass123");
    await userEvent.click(screen.getByRole("button", { name: /sign up/i }));

    expect((await screen.findByRole("status")).textContent).toBe("Account created. Sign in to continue.");

    await userEvent.type(screen.getByLabelText(/email/i), "new@example.com");
    await userEvent.type(screen.getByLabelText(/password/i), "ValidPass123");
    await userEvent.click(screen.getByRole("button", { name: /sign in/i }));
    expect(await screen.findByRole("heading", { level: 1, name: "Overview" })).not.toBeNull();
    expect(screen.queryByText("Account created. Sign in to continue.")).toBeNull();
  });

  it("says so, and stays on the sign in page, when the login is accepted but the session cannot be read", async () => {
    mockApi({
      "GET /api/me": [NOT_LOGGED_IN, NOT_LOGGED_IN],
      "POST /api/login": [{ status: 200, body: { code: "logged-in", message: "Logged in" } }],
    });
    render(
      <MemoryRouter initialEntries={["/signin"]}>
        <App />
      </MemoryRouter>
    );
    await userEvent.type(await screen.findByLabelText(/email/i), "user@example.com");
    await userEvent.type(screen.getByLabelText(/password/i), "ValidPass123");
    await userEvent.click(screen.getByRole("button", { name: /sign in/i }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Signed in, but the session could not be started. Check that your browser allows cookies, then try again."
    );
    expect(screen.getByRole("heading", { level: 1, name: "Sign in" })).not.toBeNull();
  });

  it("redirects a signed-out user opening /overview to the sign in page", async () => {
    mockApi({ "GET /api/me": [NOT_LOGGED_IN] });

    render(
      <MemoryRouter initialEntries={["/overview"]}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByRole("heading", { name: /sign in/i })).not.toBeNull();
  });

  it.each(["/signin", "/signup"])("redirects a signed-in user opening %s to the overview", async (path) => {
    mockApi({ "GET /api/me": [LOGGED_IN_ME], "GET /api/comparison": [COMPARISON] });

    render(
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByRole("heading", { name: "September 2026" })).not.toBeNull();
    expect(screen.queryByRole("heading", { name: /sign in|sign up/i })).toBeNull();
  });

  it("lands on the sign in page after signing up", async () => {
    mockApi({
      "GET /api/me": [NOT_LOGGED_IN],
      "POST /api/register": [{ status: 201, body: { code: "registered", message: "Registered" } }],
    });

    render(
      <MemoryRouter initialEntries={["/signup"]}>
        <App />
      </MemoryRouter>
    );
    await userEvent.type(await screen.findByLabelText(/email/i), "new@example.com");
    await userEvent.type(screen.getByLabelText(/password/i), "ValidPass123");
    await userEvent.click(screen.getByRole("button", { name: /sign up/i }));

    expect(await screen.findByRole("heading", { name: /sign in/i })).not.toBeNull();
  });

  it.each(["/transactions", "/insights", "/history"])(
    "redirects a signed-out user opening %s to the sign in page",
    async (path) => {
      mockApi({ "GET /api/me": [NOT_LOGGED_IN] });

      render(
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      );

      expect(await screen.findByRole("heading", { name: /sign in/i })).not.toBeNull();
    }
  );

  it.each([
    ["signed-in", LOGGED_IN_ME, "Go to Overview", "/overview"],
    ["signed-out", NOT_LOGGED_IN, "Go to the home page", "/"],
  ])("shows the error page at /settings to a %s user, with a way back", async (_who, me, buttonName, href) => {
    mockApi({ "GET /api/me": [me] });

    render(
      <MemoryRouter initialEntries={["/settings"]}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByRole("heading", { level: 1, name: "Page not found" })).not.toBeNull();
    expect(screen.getByRole("link", { name: buttonName }).getAttribute("href")).toBe(href);
  });

  it("shows the category changes on /insights to a signed-in user", async () => {
    mockApi({
      "GET /api/me": [LOGGED_IN_ME],
      "GET /api/category-changes": [
        {
          status: 200,
          body: {
            code: "category-changes",
            month: "2026-09",
            currency: "EUR",
            hasTransactions: true,
            changes: [
              { category: "shopping", direction: "up", amountCents: 5995 },
              { category: "other", direction: "down", amountCents: 2500 },
            ],
          },
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={["/insights"]}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByRole("heading", { name: "🔎 2 things changed this month" })).not.toBeNull();
    expect(screen.getByRole("cell", { name: "Shopping" })).not.toBeNull();
    expect(screen.getByRole("cell", { name: "Decrease €25" })).not.toBeNull();
  });

  it("shows the transactions of the latest month on /transactions to a signed-in user", async () => {
    mockApi({
      "GET /api/me": [LOGGED_IN_ME],
      "GET /api/transactions": [
        {
          status: 200,
          body: {
            code: "transactions",
            month: "2026-09",
            transactions: [
              { id: "1", date: "2026-09-30", counterparty: "Bank", details: "Account fee", amountCents: -490, currency: "EUR", category: "fees" },
            ],
          },
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={["/transactions"]}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByRole("heading", { name: "September 2026" })).not.toBeNull();
    expect(screen.getByText("Fees · 30.09.2026")).not.toBeNull();
    expect(screen.getByText("-€4.90")).not.toBeNull();
  });

  it.each([
    [
      "/overview",
      "Overview",
      {
        "GET /api/comparison": [COMPARISON],
        "GET /api/transactions?month=2026-09&convert=false": [NO_RECENT_TRANSACTIONS],
      },
    ],
    [
      "/transactions",
      "Transactions",
      {
        "GET /api/transactions": [
          { status: 200, body: { code: "transactions", month: "2026-09", transactions: [] } },
        ],
      },
    ],
    [
      "/insights",
      "Insights",
      {
        "GET /api/category-changes": [
          {
            status: 200,
            body: {
              code: "category-changes",
              month: "2026-09",
              currency: "EUR",
              hasTransactions: false,
              changes: [],
            },
          },
        ],
      },
    ],
  ])(
    "shows who is signed in above the heading on %s, with one main and one h1",
    async (path, title, routes) => {
      mockApi({ "GET /api/me": [LOGGED_IN_ME], ...routes });

      render(
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      );

      const heading = await screen.findByRole("heading", { level: 1, name: title });
      const user = screen.getByText("Logged in as user@example.com");
      expect(user.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(screen.getAllByRole("main")).toHaveLength(1);
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    }
  );

  describe("currency dropdown", () => {
    const NO_CATEGORY_CHANGES = {
      status: 200,
      body: { code: "category-changes", month: "2026-09", currency: "EUR", hasTransactions: false, changes: [] },
    };

    beforeEach(() => {
      localStorage.clear();
    });

    it.each([
      [
        "/overview",
        true,
        {
          "GET /api/comparison": [COMPARISON],
          "GET /api/transactions?month=2026-09&convert=false": [NO_RECENT_TRANSACTIONS],
        },
      ],
      ["/insights", true, { "GET /api/category-changes": [NO_CATEGORY_CHANGES] }],
      [
        "/transactions",
        true,
        {
          "GET /api/transactions": [
            { status: 200, body: { code: "transactions", month: "2026-09", transactions: [] } },
          ],
        },
      ],
    ])("%s shows the currency dropdown: %s", async (path, shown, routes) => {
      mockApi({ "GET /api/me": [LOGGED_IN_ME], ...routes });

      render(
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      );

      await screen.findByRole("heading", { level: 1 });
      expect(screen.queryByText("Currency") !== null).toBe(shown);
    });

    it("keeps the chosen currency when the user moves to another page", async () => {
      localStorage.setItem("spendwise.currency", "USD");
      mockApi({
        "GET /api/me": [LOGGED_IN_ME],
        "GET /api/comparison": [COMPARISON],
        "GET /api/transactions?month=2026-09&convert=false": [NO_RECENT_TRANSACTIONS],
        "GET /api/category-changes": [NO_CATEGORY_CHANGES],
      });
      render(
        <MemoryRouter initialEntries={["/overview"]}>
          <App />
        </MemoryRouter>
      );
      await screen.findByRole("heading", { level: 1, name: "Overview" });
      expect(screen.getByRole("button", { name: "Currency USD · US Dollar" })).not.toBeNull();

      const nav = screen.getByRole("navigation", { name: "Main" });
      await userEvent.click(within(nav).getByRole("link", { name: "Insights" }));

      await screen.findByRole("heading", { level: 1, name: "Insights" });
      expect(screen.getByRole("button", { name: "Currency USD · US Dollar" })).not.toBeNull();
    });
  });

  describe("a session that ended", () => {
    const SESSION_ENDED = "Your session ended. Sign in again.";

    // An earlier test may have saved a currency in the browser, which would change the requests.
    beforeEach(() => {
      localStorage.clear();
    });

    it.each([
      ["/overview", "Overview", { "GET /api/comparison": [NOT_LOGGED_IN] }],
      ["/transactions", "Transactions", { "GET /api/transactions": [NOT_LOGGED_IN] }],
      ["/insights", "Insights", { "GET /api/category-changes": [NOT_LOGGED_IN] }],
    ])("sends the user from %s to the sign-in page with a message, not to an error that Retry cannot fix", async (path, _name, routes) => {
      mockApi({ "GET /api/me": [LOGGED_IN_ME], ...routes });

      render(
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      );

      expect(await screen.findByRole("heading", { level: 1, name: "Sign in" })).not.toBeNull();
      expect(screen.getByRole("status").textContent).toBe(SESSION_ENDED);
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.queryByText("Not logged in")).toBeNull();
      expect(screen.queryByText(/user@example\.com/)).toBeNull();
    });

    it("shows the Overview again, without the message, after the user signs in again", async () => {
      mockApi({
        "GET /api/me": [LOGGED_IN_ME, LOGGED_IN_ME],
        "GET /api/comparison": [NOT_LOGGED_IN, COMPARISON],
        "GET /api/transactions?month=2026-09&convert=false": [NO_RECENT_TRANSACTIONS],
        "POST /api/login": [{ status: 200, body: { code: "logged-in", message: "Logged in" } }],
      });
      render(
        <MemoryRouter initialEntries={["/overview"]}>
          <App />
        </MemoryRouter>
      );
      await screen.findByText(SESSION_ENDED);

      await userEvent.type(screen.getByLabelText(/email/i), "user@example.com");
      await userEvent.type(screen.getByLabelText(/password/i), "ValidPass123");
      await userEvent.click(screen.getByRole("button", { name: /sign in/i }));

      expect(await screen.findByRole("heading", { level: 1, name: "Overview" })).not.toBeNull();
      expect(screen.queryByText(SESSION_ENDED)).toBeNull();
    });

    it("shows no message after the user signs out on purpose", async () => {
      mockApi({
        "GET /api/me": [LOGGED_IN_ME],
        "GET /api/comparison": [COMPARISON],
        "GET /api/transactions?month=2026-09&convert=false": [NO_RECENT_TRANSACTIONS],
        "POST /api/logout": [{ status: 200, body: { code: "logged-out", message: "Logged out" } }],
      });
      render(
        <MemoryRouter initialEntries={["/overview"]}>
          <App />
        </MemoryRouter>
      );

      await userEvent.click(await screen.findByRole("button", { name: /sign out/i }));

      expect(await screen.findByRole("heading", { level: 1, name: "Sign in" })).not.toBeNull();
      expect(screen.queryByRole("status")).toBeNull();
    });

    it("ignores a late 401 that arrives after the user has signed out", async () => {
      mockApi({
        "GET /api/me": [LOGGED_IN_ME],
        "GET /api/comparison": [COMPARISON],
        "GET /api/transactions?month=2026-09&convert=false": [NO_RECENT_TRANSACTIONS],
        "POST /api/logout": [{ status: 200, body: { code: "logged-out", message: "Logged out" } }],
        "GET /api/late": [NOT_LOGGED_IN],
      });
      render(
        <MemoryRouter initialEntries={["/overview"]}>
          <App />
        </MemoryRouter>
      );
      await userEvent.click(await screen.findByRole("button", { name: /sign out/i }));
      await screen.findByRole("heading", { level: 1, name: "Sign in" });

      await act(async () => {
        await apiFetch("/api/late");
      });

      expect(screen.queryByRole("status")).toBeNull();
    });
  });
});
