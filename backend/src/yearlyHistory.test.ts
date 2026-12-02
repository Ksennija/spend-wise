import request from "supertest";
import { createApp } from "./app.js";
import { prisma } from "./db/client.js";
import { pool } from "./db/pool.js";

const USER_EMAIL = "yearly-history-a@example.com";
const OTHER_USER_EMAIL = "yearly-history-b@example.com";
const PASSWORD = "ValidPass123";
const HOME = "ZXF"; // an unusual code, so the tests never touch real cached rates

function tx(date: string, amountCents: number) {
  return { date: new Date(`${date}T00:00:00Z`), amountCents, currency: HOME, counterparty: "Shop", details: "Test" };
}

async function loggedInAgent(email: string) {
  const agent = request.agent(createApp());
  await agent.post("/api/register").send({ email, password: PASSWORD });
  await agent.post("/api/login").send({ email, password: PASSWORD });
  const user = await prisma.user.findUnique({ where: { email } });
  return { agent, userId: user!.id };
}

describe("GET /api/yearly-history", () => {
  afterEach(async () => {
    for (const email of [USER_EMAIL, OTHER_USER_EMAIL]) {
      const user = await prisma.user.findUnique({ where: { email } });
      if (user) {
        await prisma.session.deleteMany({ where: { sess: { path: ["userId"], equals: user.id } } });
      }
    }
    await prisma.user.deleteMany({ where: { email: { in: [USER_EMAIL, OTHER_USER_EMAIL] } } });
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it("answers 401 when not logged in", async () => {
    const res = await request(createApp()).get("/api/yearly-history");

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ code: "unauthenticated", message: "Not logged in" });
  });

  it("rejects a malformed year and currency with 400", async () => {
    const { agent } = await loggedInAgent(USER_EMAIL);

    const year = await agent.get("/api/yearly-history?year=26");
    const letters = await agent.get("/api/yearly-history?year=abcd");
    const currency = await agent.get("/api/yearly-history?currency=EURO");

    expect(year.status).toBe(400);
    expect(year.body.code).toBe("invalid-year");
    expect(letters.status).toBe(400);
    expect(letters.body.code).toBe("invalid-year");
    expect(currency.status).toBe(400);
    expect(currency.body.code).toBe("invalid-currency");
  });

  it("returns the twelve months, the totals and the years", async () => {
    const { agent, userId } = await loggedInAgent(USER_EMAIL);
    await prisma.transaction.createMany({
      data: [tx("2025-06-10", -1000), tx("2026-01-05", 10000), tx("2026-01-20", -2500)].map((t) => ({ ...t, userId })),
    });

    const res = await agent.get(`/api/yearly-history?year=2026&currency=${HOME.toLowerCase()}`);

    expect(res.status).toBe(200);
    expect(res.body.code).toBe("yearly-history");
    expect(res.body.year).toBe(2026);
    expect(res.body.years).toEqual([2026, 2025]);
    expect(res.body.currency).toBe(HOME);
    expect(res.body.months).toHaveLength(12);
    expect(res.body.months[0]).toEqual({ month: "2026-01", incomeCents: 10000, spendingCents: 2500, netCents: 7500 });
    expect(res.body.totals).toEqual({ incomeCents: 10000, spendingCents: 2500, netCents: 7500 });
    expect(res.body.previousTotals).toEqual({ incomeCents: 0, spendingCents: 1000, netCents: -1000 });
    expect(res.body.change).toEqual({ incomePercent: null, spendingPercent: 150 });
    expect(res.body.savingsRatePercent).toBe(75);
    expect(res.body.bestMonth).toEqual({ month: "2026-01", savingsRatePercent: 75 });
    expect(res.body.ratesApproximate).toBe(false);
    expect(res.body.unconvertedCount).toBe(0);
  });

  it("uses the year of the latest transaction without a year, but an explicit year even when newer ones exist", async () => {
    const { agent, userId } = await loggedInAgent(USER_EMAIL);
    await prisma.transaction.createMany({
      data: [tx("2025-03-10", -100), tx("2026-02-10", -300)].map((t) => ({ ...t, userId })),
    });

    const latest = await agent.get(`/api/yearly-history?currency=${HOME}`);
    const explicit = await agent.get(`/api/yearly-history?year=2025&currency=${HOME}`);

    expect(latest.body.year).toBe(2026);
    expect(explicit.body.year).toBe(2025);
    expect(explicit.body.totals.spendingCents).toBe(100);
  });

  it("never includes another user's transactions", async () => {
    const { agent } = await loggedInAgent(USER_EMAIL);
    const other = await loggedInAgent(OTHER_USER_EMAIL);
    await prisma.transaction.createMany({ data: [{ ...tx("2026-08-10", -5000), userId: other.userId }] });

    const res = await agent.get(`/api/yearly-history?year=2026&currency=${HOME}`);

    expect(res.body.totals).toEqual({ incomeCents: 0, spendingCents: 0, netCents: 0 });
    expect(res.body.years).toEqual([]);
  });
});
