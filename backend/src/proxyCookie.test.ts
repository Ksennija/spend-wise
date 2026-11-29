import request from "supertest";
import { createApp } from "./app.js";
import { prisma } from "./db/client.js";
import { pool } from "./db/pool.js";

const EMAIL = "proxy-cookie@example.com";
const PASSWORD = "ValidPass123";

// What a proxy that ends HTTPS does: the client used HTTPS, the proxy talks plain HTTP to the server
// and says so in this header.
const BEHIND_HTTPS_PROXY = { "X-Forwarded-Proto": "https" };

async function registerAndLogin() {
  const app = createApp();
  await request(app).post("/api/register").send({ email: EMAIL, password: PASSWORD });
  return request(app).post("/api/login").set(BEHIND_HTTPS_PROXY).send({ email: EMAIL, password: PASSWORD });
}

describe("the session cookie in production, behind a proxy that ends HTTPS", () => {
  const original = { NODE_ENV: process.env.NODE_ENV, TRUST_PROXY: process.env.TRUST_PROXY };

  beforeEach(() => {
    process.env.NODE_ENV = "production";
  });

  afterEach(async () => {
    process.env.NODE_ENV = original.NODE_ENV;
    if (original.TRUST_PROXY === undefined) delete process.env.TRUST_PROXY;
    else process.env.TRUST_PROXY = original.TRUST_PROXY;

    const user = await prisma.user.findUnique({ where: { email: EMAIL } });
    if (user) {
      await prisma.session.deleteMany({ where: { sess: { path: ["userId"], equals: user.id } } });
      await prisma.user.deleteMany({ where: { email: EMAIL } });
    }
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it("answers the login with 200 but sets no cookie when the proxy is not trusted, so nobody stays signed in", async () => {
    delete process.env.TRUST_PROXY;

    const res = await registerAndLogin();

    expect(res.status).toBe(200);
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("sets the secure session cookie when TRUST_PROXY says one proxy is in front", async () => {
    process.env.TRUST_PROXY = "1";

    const res = await registerAndLogin();

    expect(res.status).toBe(200);
    const cookie = String(res.headers["set-cookie"]);
    expect(cookie).toContain("connect.sid=");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("HttpOnly");
  });
});
