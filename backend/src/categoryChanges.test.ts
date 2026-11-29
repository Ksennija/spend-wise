import { jest } from "@jest/globals";
import request from "supertest";
import { createApp } from "./app.js";
import { prisma } from "./db/client.js";
import { pool } from "./db/pool.js";

const USER_EMAIL = "category-changes-a@example.com";
const OTHER_USER_EMAIL = "category-changes-b@example.com";
const PASSWORD = "ValidPass123";

// An unusual code, so the test never touches real cached rates or the rate API.
const HOME = "ZXC";

function tx(date: string, amountCents: number, counterparty: string) {
  return { date: new Date(`${date}T00:00:00Z`), amountCents, currency: HOME, counterparty, details: "Test" };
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

describe("GET /api/category-changes", () => {
  afterEach(async () => {
    for (const email of [USER_EMAIL, OTHER_USER_EMAIL]) {
      const user = await prisma.user.findUnique({ where: { email } });
      if (user) {
        await prisma.session.deleteMany({ where: { sess: { path: ["userId"], equals: user.id } } });
      }
    }
    // Transactions are removed with their user (cascade delete).
    await prisma.user.deleteMany({ where: { email: { in: [USER_EMAIL, OTHER_USER_EMAIL] } } });
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it("lists the categories that changed in the latest month against the same days of the month before", async () => {
    const { agent, userId } = await loggedInAgent(USER_EMAIL);
    await prisma.transaction.createMany({
      data: [
        tx("2026-08-05", -10000, "REWE Markt"),
        tx("2026-08-25", -10000, "REWE Markt"), // after day 10, so not compared
        tx("2026-09-10", -15000, "REWE Markt"),
      ].map((t) => ({ ...t, userId })),
    });

    const res = await agent.get("/api/category-changes");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      code: "category-changes",
      month: "2026-09",
      currency: HOME,
      hasTransactions: true,
      changes: [{ category: "groceries", direction: "up", amountCents: 5000 }],
      ratesApproximate: false,
      unconvertedCount: 0,
    });
  });

  it("rejects a request without a session with 401 unauthenticated (Test Case 21)", async () => {
    const res = await request(createApp()).get("/api/category-changes");

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ code: "unauthenticated", message: "Not logged in" });
  });

  it("rejects a currency that is not three letters with 400 invalid-currency", async () => {
    const { agent } = await loggedInAgent(USER_EMAIL);

    const res = await agent.get("/api/category-changes?currency=EU");

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ code: "invalid-currency", message: "Currency must be a three-letter code" });
  });

  it("answers 200 with no transactions for a user who has none", async () => {
    const { agent } = await loggedInAgent(USER_EMAIL);

    const res = await agent.get("/api/category-changes");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      code: "category-changes",
      currency: "EUR",
      hasTransactions: false,
      changes: [],
    });
  });

  it("never includes another user's transactions (Test Case 22)", async () => {
    const owner = await loggedInAgent(USER_EMAIL);
    await prisma.transaction.createMany({
      data: [
        tx("2026-08-05", -10000, "REWE Markt"),
        tx("2026-09-10", -15000, "REWE Markt"),
      ].map((t) => ({ ...t, userId: owner.userId })),
    });
    const other = await loggedInAgent(OTHER_USER_EMAIL);

    const res = await other.agent.get("/api/category-changes");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ hasTransactions: false, changes: [] });
  });

  it("answers 200 and counts the transactions of a currency the rate service does not know, instead of failing", async () => {
    const UNKNOWN = "ZXE";
    const { agent, userId } = await loggedInAgent(USER_EMAIL);
    await prisma.transaction.createMany({
      data: [
        { ...tx("2026-08-05", -10000, "REWE Markt"), userId },
        { ...tx("2026-09-10", -15000, "REWE Markt"), userId },
        { ...tx("2026-09-10", -900, "Zara"), currency: UNKNOWN, userId },
      ],
    });
    const fetchMock = mockRateServiceWithUnknown(UNKNOWN);

    try {
      const res = await agent.get("/api/category-changes");

      expect(res.status).toBe(200);
      expect(res.body.unconvertedCount).toBe(1);
      expect(res.body.changes).toEqual([{ category: "groceries", direction: "up", amountCents: 5000 }]);
    } finally {
      fetchMock.mockRestore();
    }
  });
});
