import request from "supertest";
import { createApp } from "./app.js";
import { prisma } from "./db/client.js";
import { pool } from "./db/pool.js";

const USER_EMAIL = "monthly-spending-a@example.com";
const PASSWORD = "ValidPass123";
const HOME = "ZXC"; // an unusual code, so the tests never touch real cached rates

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

describe("GET /api/monthly-spending", () => {
  afterEach(async () => {
    const user = await prisma.user.findUnique({ where: { email: USER_EMAIL } });
    if (user) {
      await prisma.session.deleteMany({ where: { sess: { path: ["userId"], equals: user.id } } });
    }
    await prisma.user.deleteMany({ where: { email: USER_EMAIL } });
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it("answers 401 when not logged in", async () => {
    const res = await request(createApp()).get("/api/monthly-spending");

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ code: "unauthenticated", message: "Not logged in" });
  });

  it("rejects a malformed month and currency with 400", async () => {
    const { agent } = await loggedInAgent(USER_EMAIL);

    const month = await agent.get("/api/monthly-spending?month=2026-13");
    const currency = await agent.get("/api/monthly-spending?currency=EURO");

    expect(month.status).toBe(400);
    expect(month.body.code).toBe("invalid-month");
    expect(currency.status).toBe(400);
    expect(currency.body.code).toBe("invalid-currency");
  });

  it("returns the six months with their spending", async () => {
    const { agent, userId } = await loggedInAgent(USER_EMAIL);
    await prisma.transaction.createMany({
      data: [tx("2026-06-10", -1000), tx("2026-08-03", -1500)].map((t) => ({ ...t, userId })),
    });

    const res = await agent.get(`/api/monthly-spending?month=2026-08&currency=${HOME}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      code: "monthly-spending",
      month: "2026-08",
      currency: HOME,
      months: [
        { month: "2026-03", spendingCents: 0 },
        { month: "2026-04", spendingCents: 0 },
        { month: "2026-05", spendingCents: 0 },
        { month: "2026-06", spendingCents: 1000 },
        { month: "2026-07", spendingCents: 0 },
        { month: "2026-08", spendingCents: 1500 },
      ],
      ratesApproximate: false,
      unconvertedCount: 0,
    });
  });
});
