import { jest } from "@jest/globals";
import request from "supertest";
import { createApp } from "./app.js";
import { prisma } from "./db/client.js";
import { pool } from "./db/pool.js";

const USER_EMAIL = "transactions-a@example.com";
const OTHER_USER_EMAIL = "transactions-b@example.com";
const PASSWORD = "ValidPass123";

// ZXB is the home currency and ZXA a foreign one, so the tests never touch real cached rates.
const HOME = "ZVB";
const FOREIGN = "ZVA";
const UNAUTHENTICATED = { code: "unauthenticated", message: "Not logged in" };

function tx(date: string, amountCents: number, currency = "EUR", counterparty = "Shop") {
  return { date: new Date(`${date}T00:00:00Z`), amountCents, currency, counterparty, details: "Test" };
}

async function loggedInAgent(email: string) {
  const agent = request.agent(createApp());
  await agent.post("/api/register").send({ email, password: PASSWORD });
  await agent.post("/api/login").send({ email, password: PASSWORD });
  const user = await prisma.user.findUnique({ where: { email } });
  return { agent, userId: user!.id };
}

// The rate service as the real one answers: 422 for a currency it does not know, an empty list
// (no rate needed) for the question about the target currency alone.
function mockRateServiceWithUnknown(unknown: string) {
  return jest.spyOn(globalThis, "fetch").mockImplementation(async (input) =>
    String(input).includes(unknown)
      ? new Response(null, { status: 422 })
      : new Response("[]", { status: 200 }),
  );
}

describe("GET /api/transactions", () => {
  afterEach(async () => {
    jest.restoreAllMocks();
    for (const email of [USER_EMAIL, OTHER_USER_EMAIL]) {
      const user = await prisma.user.findUnique({ where: { email } });
      if (user) {
        await prisma.session.deleteMany({ where: { sess: { path: ["userId"], equals: user.id } } });
      }
    }
    // Transactions are removed with their user (cascade delete).
    await prisma.user.deleteMany({ where: { email: { in: [USER_EMAIL, OTHER_USER_EMAIL] } } });
    await prisma.exchangeRate.deleteMany({ where: { base: FOREIGN } });
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it("returns the month's transactions with all fields, newest first", async () => {
    const { agent, userId } = await loggedInAgent(USER_EMAIL);
    await prisma.transaction.createMany({
      data: [
        tx("2026-08-01", 30000, "EUR", "Acme"),
        tx("2026-08-15", -1500, "EUR", "Rewe"),
        tx("2026-08-31", -100, "EUR", "Bank"),
      ].map((t) => ({ ...t, userId })),
    });

    const res = await agent.get("/api/transactions?month=2026-08");

    expect(res.status).toBe(200);
    expect(res.body.code).toBe("transactions");
    expect(res.body.month).toBe("2026-08");
    expect(res.body.transactions).toEqual([
      { id: expect.any(String), date: "2026-08-31", counterparty: "Bank", details: "Test", amountCents: -100, currency: "EUR", category: "other", convertedAmountCents: -100 },
      { id: expect.any(String), date: "2026-08-15", counterparty: "Rewe", details: "Test", amountCents: -1500, currency: "EUR", category: "groceries", convertedAmountCents: -1500 },
      { id: expect.any(String), date: "2026-08-01", counterparty: "Acme", details: "Test", amountCents: 30000, currency: "EUR", category: "income", convertedAmountCents: 30000 },
    ]);
  });

  it("gives money going out the other category, not income, when its words match an income rule", async () => {
    const { agent, userId } = await loggedInAgent(USER_EMAIL);
    await prisma.transaction.createMany({
      data: [
        { ...tx("2026-08-10", -5000, "EUR", "Acme GmbH"), userId },
        { ...tx("2026-08-11", 5000, "EUR", "Acme GmbH"), userId },
      ],
    });

    const res = await agent.get("/api/transactions?month=2026-08");

    expect(res.body.transactions.map((t: { amountCents: number; category: string }) => [t.amountCents, t.category])).toEqual([
      [5000, "income"],
      [-5000, "other"],
    ]);
  });

  it("gives every transaction a category from the rules", async () => {
    const { agent, userId } = await loggedInAgent(USER_EMAIL);
    const row = (counterparty: string, details: string, amountCents: number) => ({
      ...tx("2026-08-10", amountCents, "EUR", counterparty),
      details,
      userId,
    });
    await prisma.transaction.createMany({
      data: [
        row("Café Luna", "Card payment coffee", -380),
        row("Amazon", "Refund", 1899),
        row("Anna Weber", "Transfer", 2500),
        row("Anna Weber", "Transfer dinner split", -2500),
      ],
    });

    const res = await agent.get("/api/transactions?month=2026-08");

    const categories = Object.fromEntries(
      res.body.transactions.map((t: { details: string; amountCents: number; category: string }) => [
        `${t.details}|${t.amountCents}`,
        t.category,
      ]),
    );
    expect(categories).toEqual({
      "Card payment coffee|-380": "eating-out",
      "Refund|1899": "shopping",
      "Transfer|2500": "income",
      "Transfer dinner split|-2500": "other",
    });
  });

  it("includes the first and last day of the month and excludes the days around it", async () => {
    const { agent, userId } = await loggedInAgent(USER_EMAIL);
    await prisma.transaction.createMany({
      data: [
        tx("2026-07-31", -1),
        tx("2026-08-01", -2),
        tx("2026-08-31", -3),
        tx("2026-09-01", -4),
      ].map((t) => ({ ...t, userId })),
    });

    const res = await agent.get("/api/transactions?month=2026-08");

    expect(res.body.transactions.map((t: { date: string }) => t.date)).toEqual(["2026-08-31", "2026-08-01"]);
  });

  it("keeps the original amount and currency of each transaction next to the converted amount", async () => {
    const { agent, userId } = await loggedInAgent(USER_EMAIL);
    await prisma.exchangeRate.create({
      data: { date: new Date("2026-08-05T00:00:00Z"), base: FOREIGN, quote: HOME, rate: 2 },
    });
    await prisma.transaction.createMany({
      data: [tx("2026-08-05", -1000, FOREIGN), tx("2026-08-06", -1000, HOME)].map((t) => ({ ...t, userId })),
    });

    const res = await agent.get(`/api/transactions?month=2026-08&currency=${HOME}`);

    expect(res.status).toBe(200);
    expect(
      res.body.transactions.map((t: { amountCents: number; currency: string; convertedAmountCents: number }) => [
        t.amountCents,
        t.currency,
        t.convertedAmountCents,
      ]),
    ).toEqual([
      [-1000, HOME, -1000],
      [-1000, FOREIGN, -2000],
    ]);
  });

  it("returns an empty list for a month without transactions", async () => {
    const { agent, userId } = await loggedInAgent(USER_EMAIL);
    await prisma.transaction.createMany({ data: [{ ...tx("2026-08-05", -1000), userId }] });

    const res = await agent.get("/api/transactions?month=2026-07");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      code: "transactions",
      month: "2026-07",
      currency: "EUR",
      ratesAvailable: true,
      ratesApproximate: false,
      unconvertedCount: 0,
      transactions: [],
    });
  });

  describe("without a month", () => {
    it("uses the month of the user's most recent transaction", async () => {
      const { agent, userId } = await loggedInAgent(USER_EMAIL);
      const other = await loggedInAgent(OTHER_USER_EMAIL);
      await prisma.transaction.createMany({
        data: [tx("2026-07-05", -1000), tx("2026-08-03", -1500), tx("2026-08-20", 30000)].map((t) => ({ ...t, userId })),
      });
      // Another user's later transaction must not move this user's default month.
      await prisma.transaction.createMany({ data: [{ ...tx("2026-09-10", -100), userId: other.userId }] });

      const res = await agent.get("/api/transactions");

      expect(res.status).toBe(200);
      expect(res.body.month).toBe("2026-08");
      expect(res.body.transactions.map((t: { date: string }) => t.date)).toEqual(["2026-08-20", "2026-08-03"]);
    });

    it("falls back to the current month with an empty list when the user has no transactions", async () => {
      const { agent } = await loggedInAgent(USER_EMAIL);

      const res = await agent.get("/api/transactions");

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        code: "transactions",
        month: new Date().toISOString().slice(0, 7),
        currency: "EUR",
        ratesAvailable: true,
        ratesApproximate: false,
        unconvertedCount: 0,
        transactions: [],
      });
    });

    it("still uses an explicit month even when newer transactions exist", async () => {
      const { agent, userId } = await loggedInAgent(USER_EMAIL);
      await prisma.transaction.createMany({
        data: [tx("2026-07-05", -1000), tx("2026-09-03", -1500)].map((t) => ({ ...t, userId })),
      });

      const res = await agent.get("/api/transactions?month=2026-07");

      expect(res.body.month).toBe("2026-07");
      expect(res.body.transactions).toHaveLength(1);
      expect(res.body.transactions[0].amountCents).toBe(-1000);
    });
  });

  it("never includes another user's transactions", async () => {
    const { agent, userId } = await loggedInAgent(USER_EMAIL);
    const other = await loggedInAgent(OTHER_USER_EMAIL);
    await prisma.transaction.createMany({ data: [{ ...tx("2026-08-05", -1000, "EUR", "Mine"), userId }] });
    await prisma.transaction.createMany({ data: [{ ...tx("2026-08-06", -2000, "EUR", "Theirs"), userId: other.userId }] });

    const res = await agent.get("/api/transactions?month=2026-08");

    expect(res.body.transactions.map((t: { counterparty: string }) => t.counterparty)).toEqual(["Mine"]);
  });

  it.each(["abc", "2026-13", "2026-8", "2026-00", ""])("rejects the malformed month %p with 400 invalid-month", async (month) => {
    const { agent } = await loggedInAgent(USER_EMAIL);

    const res = await agent.get(`/api/transactions?month=${month}`);

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("invalid-month");
  });

  it("rejects a month given twice with 400 invalid-month", async () => {
    const { agent } = await loggedInAgent(USER_EMAIL);

    const res = await agent.get("/api/transactions?month=2026-08&month=2026-09");

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("invalid-month");
  });

  it("rejects a request without a session with 401 unauthenticated", async () => {
    const res = await request(createApp()).get("/api/transactions?month=2026-08");

    expect(res.status).toBe(401);
    expect(res.body).toEqual(UNAUTHENTICATED);
  });

  it("answers 500 server-error without details when the database fails", async () => {
    const { agent } = await loggedInAgent(USER_EMAIL);
    jest.spyOn(console, "error").mockImplementation(() => {});
    jest.spyOn(prisma.transaction, "findMany").mockRejectedValue(new Error("db down: secret detail"));

    const res = await agent.get("/api/transactions?month=2026-08");

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ code: "server-error", message: "Something went wrong" });
  });

  describe("with a currency", () => {
    it("keeps a transaction of a currency the rate service does not know in the list, unconverted, and counts it", async () => {
      const UNKNOWN = "ZVD";
      const { agent, userId } = await loggedInAgent(USER_EMAIL);
      await prisma.transaction.createMany({
        data: [tx("2026-08-10", -1000, HOME), tx("2026-08-11", -500, UNKNOWN)].map((t) => ({ ...t, userId })),
      });
      const fetchMock = mockRateServiceWithUnknown(UNKNOWN);

      try {
        const res = await agent.get(`/api/transactions?month=2026-08&currency=${HOME}`);

        expect(res.status).toBe(200);
        expect(res.body.ratesAvailable).toBe(true);
        expect(res.body.unconvertedCount).toBe(1);
        expect(
          res.body.transactions.map((t: { amountCents: number; currency: string; convertedAmountCents: number | null }) => [
            t.amountCents,
            t.currency,
            t.convertedAmountCents,
          ]),
        ).toEqual([
          [-500, UNKNOWN, null],
          [-1000, HOME, -1000],
        ]);
      } finally {
        fetchMock.mockRestore();
      }
    });

    it("converts each amount into the currency from the query, case-insensitively", async () => {
      const { agent, userId } = await loggedInAgent(USER_EMAIL);
      await prisma.exchangeRate.create({
        data: { date: new Date("2026-08-10T00:00:00Z"), base: FOREIGN, quote: HOME, rate: 3 },
      });
      await prisma.transaction.createMany({
        data: [tx("2026-08-10", -1000, FOREIGN), tx("2026-08-11", -200, HOME)].map((t) => ({ ...t, userId })),
      });

      const res = await agent.get(`/api/transactions?month=2026-08&currency=${HOME.toLowerCase()}`);

      expect(res.status).toBe(200);
      expect(res.body.currency).toBe(HOME);
      expect(res.body.ratesAvailable).toBe(true);
      expect(res.body.transactions.map((t: { amountCents: number; currency: string; convertedAmountCents: number }) => [
        t.amountCents,
        t.currency,
        t.convertedAmountCents,
      ])).toEqual([
        [-200, HOME, -200],
        [-1000, FOREIGN, -3000],
      ]);
    });

    it("picks the most common currency itself when the query has none", async () => {
      const { agent, userId } = await loggedInAgent(USER_EMAIL);
      await prisma.transaction.createMany({
        data: [tx("2026-08-10", -1000, HOME), tx("2026-08-11", -200, HOME)].map((t) => ({ ...t, userId })),
      });

      const res = await agent.get("/api/transactions?month=2026-08");

      expect(res.body.currency).toBe(HOME);
    });

    it("rejects a malformed currency with 400 invalid-currency", async () => {
      const { agent } = await loggedInAgent(USER_EMAIL);

      const res = await agent.get("/api/transactions?month=2026-08&currency=EURO");

      expect(res.status).toBe(400);
      expect(res.body.code).toBe("invalid-currency");
    });

    it("rejects a currency given twice with 400 invalid-currency", async () => {
      const { agent } = await loggedInAgent(USER_EMAIL);

      const res = await agent.get("/api/transactions?month=2026-08&currency=EUR&currency=USD");

      expect(res.status).toBe(400);
      expect(res.body.code).toBe("invalid-currency");
    });

    it("rejects a currency the rate service does not know with 400 invalid-currency", async () => {
      const { agent, userId } = await loggedInAgent(USER_EMAIL);
      await prisma.transaction.createMany({ data: [{ ...tx("2026-08-10", -1000, FOREIGN), userId }] });
      jest.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 422 }));

      const res = await agent.get("/api/transactions?month=2026-08&currency=ZVC");

      expect(res.status).toBe(400);
      expect(res.body.code).toBe("invalid-currency");
    });

    it("still returns the list, without converted amounts, when the rate service sends an answer that cannot be read", async () => {
      const { agent, userId } = await loggedInAgent(USER_EMAIL);
      await prisma.transaction.createMany({
        data: [tx("2026-08-10", -1000, FOREIGN), tx("2026-08-11", -200, HOME)].map((t) => ({ ...t, userId })),
      });
      const fetchMock = jest
        .spyOn(globalThis, "fetch")
        .mockResolvedValue(new Response("<html>Bad gateway</html>", { status: 200 }));

      try {
        const res = await agent.get(`/api/transactions?month=2026-08&currency=${HOME}`);

        expect(res.status).toBe(200);
        expect(res.body.ratesAvailable).toBe(false);
        expect(res.body.transactions).toHaveLength(2);
        expect(res.body.transactions.every((t: { convertedAmountCents: number | null }) => t.convertedAmountCents === null)).toBe(true);
      } finally {
        fetchMock.mockRestore();
      }
    });

    it("still returns the list, without converted amounts, when the rate service is down", async () => {
      const { agent, userId } = await loggedInAgent(USER_EMAIL);
      await prisma.transaction.createMany({
        data: [tx("2026-08-10", -1000, FOREIGN), tx("2026-08-11", -200, HOME)].map((t) => ({ ...t, userId })),
      });
      jest.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network down"));

      const res = await agent.get(`/api/transactions?month=2026-08&currency=${HOME}`);

      expect(res.status).toBe(200);
      expect(res.body.ratesAvailable).toBe(false);
      expect(res.body.transactions).toHaveLength(2);
      expect(res.body.transactions.every((t: { convertedAmountCents: number | null }) => t.convertedAmountCents === null)).toBe(true);
    });
  });

  describe("without conversion (convert=false)", () => {
    it("returns the rows without converted amounts and does not ask the rate service for anything", async () => {
      const { agent, userId } = await loggedInAgent(USER_EMAIL);
      await prisma.transaction.createMany({
        data: [tx("2026-08-10", -1000, FOREIGN), tx("2026-08-11", -200, HOME)].map((t) => ({ ...t, userId })),
      });
      const fetchMock = mockRateServiceWithUnknown("ZVD");

      try {
        const res = await agent.get(`/api/transactions?month=2026-08&currency=${HOME}&convert=false`);

        expect(res.status).toBe(200);
        expect(fetchMock).not.toHaveBeenCalled();
        expect(res.body.ratesAvailable).toBe(false);
        expect(res.body.unconvertedCount).toBe(0);
        expect(
          res.body.transactions.map((t: { amountCents: number; currency: string; convertedAmountCents: number | null }) => [
            t.amountCents,
            t.currency,
            t.convertedAmountCents,
          ]),
        ).toEqual([
          [-200, HOME, null],
          [-1000, FOREIGN, null],
        ]);
      } finally {
        fetchMock.mockRestore();
      }
    });

    it("is not broken by a stored currency the rate service does not know", async () => {
      const UNKNOWN = "ZVD";
      const { agent, userId } = await loggedInAgent(USER_EMAIL);
      await prisma.transaction.createMany({
        data: [tx("2026-08-10", -1000, HOME), tx("2026-08-11", -500, UNKNOWN)].map((t) => ({ ...t, userId })),
      });
      const fetchMock = mockRateServiceWithUnknown(UNKNOWN);

      try {
        const res = await agent.get("/api/transactions?month=2026-08&convert=false");

        expect(res.status).toBe(200);
        expect(res.body.transactions).toHaveLength(2);
        expect(fetchMock).not.toHaveBeenCalled();
      } finally {
        fetchMock.mockRestore();
      }
    });

    it("converts as usual with convert=true", async () => {
      const { agent, userId } = await loggedInAgent(USER_EMAIL);
      await prisma.exchangeRate.create({
        data: { date: new Date("2026-08-10T00:00:00Z"), base: FOREIGN, quote: HOME, rate: 3 },
      });
      await prisma.transaction.createMany({ data: [{ ...tx("2026-08-10", -1000, FOREIGN), userId }] });

      const res = await agent.get(`/api/transactions?month=2026-08&currency=${HOME}&convert=true`);

      expect(res.status).toBe(200);
      expect(res.body.ratesAvailable).toBe(true);
      expect(res.body.transactions[0].convertedAmountCents).toBe(-3000);
    });

    it.each([["yes"], ["1"], ["FALSE"], [""]])("rejects convert=%p with 400 invalid-convert", async (value) => {
      const { agent } = await loggedInAgent(USER_EMAIL);

      const res = await agent.get(`/api/transactions?month=2026-08&convert=${value}`);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ code: "invalid-convert", message: "convert must be true or false" });
    });

    it("rejects convert given twice with 400 invalid-convert", async () => {
      const { agent } = await loggedInAgent(USER_EMAIL);

      const res = await agent.get("/api/transactions?month=2026-08&convert=false&convert=true");

      expect(res.status).toBe(400);
      expect(res.body.code).toBe("invalid-convert");
    });
  });
});
