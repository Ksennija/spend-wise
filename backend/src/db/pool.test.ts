import { jest } from "@jest/globals";
import pg from "pg";
import { pool } from "./pool.js";

describe("pool", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await pool.end();
  });

  it("logs an error of an idle connection instead of letting it stop the process", () => {
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    const failure = new Error("terminating connection due to administrator command");

    expect(() => pool.emit("error", failure)).not.toThrow();

    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith("An idle database connection failed", failure);
  });

  it("is needed: a pool of pg without a listener throws on the same event, which would stop the process", async () => {
    const bare = new pg.Pool({ connectionString: "postgresql://nobody@localhost:1/none" });

    expect(() => bare.emit("error", new Error("terminating connection"))).toThrow("terminating connection");

    await bare.end();
  });

  it("keeps working after such an error: the pool can still be asked for a connection", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});

    pool.emit("error", new Error("terminating connection"));
    const result = await pool.query("select 1 as one");

    expect(result.rows[0]).toEqual({ one: 1 });
  });
});
