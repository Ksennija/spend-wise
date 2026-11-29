import bcrypt from "bcrypt";
import request from "supertest";
import { createApp } from "../../app.js";
import { prisma } from "../../db/client.js";
import { pool } from "../../db/pool.js";
import { createUser } from "../../db/userRepository.js";
import { BCRYPT_SALT_ROUNDS, bcryptRounds } from "./passwordHashing.js";

describe("bcryptRounds", () => {
  it("is 10 when nothing is set", () => {
    expect(bcryptRounds({})).toBe(10);
    expect(bcryptRounds({ BCRYPT_ROUNDS: "" })).toBe(10);
  });

  it.each([["4", 4], ["10", 10], ["12", 12], ["15", 15]])("uses BCRYPT_ROUNDS=%s", (value, expected) => {
    expect(bcryptRounds({ BCRYPT_ROUNDS: value })).toBe(expected);
  });

  it.each([["3"], ["16"], ["0"], ["-1"], ["1.5"], ["ten"], [" "]])(
    "refuses %p, so the server does not start with a wrong cost",
    (value) => {
      expect(() => bcryptRounds({ BCRYPT_ROUNDS: value })).toThrow(/BCRYPT_ROUNDS must be a whole number from 4 to 15/);
    },
  );
});

describe("password hashing in the app", () => {
  const EMAIL = "hashing-a@example.com";
  const OLD_EMAIL = "hashing-b@example.com";
  const PASSWORD = "ValidPass123";

  afterEach(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [EMAIL, OLD_EMAIL] } } });
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it("uses the lowest cost in the tests, set by the test setup", () => {
    expect(BCRYPT_SALT_ROUNDS).toBe(4);
  });

  it("hashes a new password with the configured cost", async () => {
    const app = createApp();

    await request(app).post("/api/register").send({ email: EMAIL, password: PASSWORD });

    const user = await prisma.user.findUnique({ where: { email: EMAIL } });
    expect(bcrypt.getRounds(user!.passwordHash)).toBe(BCRYPT_SALT_ROUNDS);
  });

  it("still logs in a user whose password was hashed at the production cost of 10", async () => {
    await createUser(OLD_EMAIL, bcrypt.hashSync(PASSWORD, 10));
    const app = createApp();

    const res = await request(app).post("/api/login").send({ email: OLD_EMAIL, password: PASSWORD });

    expect(res.status).toBe(200);
  });
});
