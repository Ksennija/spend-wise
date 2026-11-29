import { jest } from "@jest/globals";
import { createShutdown, shutdownTimeoutMs } from "./shutdown.js";

// A server whose close() finishes when the test says so, or never.
function fakeServer(behaviour: "closes" | "never" | "fails" = "closes") {
  const events: string[] = [];
  const server = {
    close: jest.fn((callback: (error?: Error) => void) => {
      events.push("server closed");
      if (behaviour === "closes") callback();
      if (behaviour === "fails") callback(new Error("close failed"));
    }),
    closeAllConnections: jest.fn(() => {
      events.push("connections closed");
    }),
  };
  return { server, events };
}

function setup(behaviour: "closes" | "never" | "fails" = "closes", release?: () => Promise<void>) {
  const { server, events } = fakeServer(behaviour);
  const exit = jest.fn<(code: number) => void>();
  const log = jest.fn<(message: string) => void>();
  const logError = jest.fn<(message: string, error?: unknown) => void>();
  const releaseResources = jest.fn(
    release ??
      (async () => {
        events.push("resources released");
      }),
  );
  const shutdown = createShutdown({ server, releaseResources, timeoutMs: 10_000, exit, log, logError });
  return { shutdown, server, exit, log, logError, releaseResources, events };
}

describe("createShutdown", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("closes the server, then releases the database connections, then exits with 0", async () => {
    const { shutdown, exit, events, log } = setup();

    await shutdown("SIGTERM");

    expect(events).toEqual(["server closed", "resources released"]);
    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);
    expect(log).toHaveBeenCalledWith("SIGTERM received, shutting down");
  });

  it("does not force anything after a clean shutdown, however long the clock runs on", async () => {
    const { shutdown, exit, server } = setup();
    await shutdown("SIGINT");

    await jest.advanceTimersByTimeAsync(60_000);

    expect(server.closeAllConnections).not.toHaveBeenCalled();
    expect(exit).toHaveBeenCalledTimes(1);
  });

  it("closes the remaining connections and exits with 1 when a request never ends", async () => {
    const { shutdown, exit, server, logError, releaseResources } = setup("never");
    void shutdown("SIGTERM");

    await jest.advanceTimersByTimeAsync(9_999);
    expect(exit).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1);

    expect(server.closeAllConnections).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(1);
    expect(logError).toHaveBeenCalledWith("Shutdown did not finish in 10000 ms, closing the remaining connections");
    expect(releaseResources).not.toHaveBeenCalled();
  });

  it("exits at once with 1 on a second signal while shutting down", async () => {
    const { shutdown, exit, log } = setup("never");
    void shutdown("SIGTERM");

    await shutdown("SIGINT");

    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(1);
    expect(log).toHaveBeenCalledWith("SIGINT received again, exiting now");
  });

  it("starts the shutdown once, however many signals arrive", async () => {
    const { shutdown, server } = setup("never");

    void shutdown("SIGTERM");
    void shutdown("SIGTERM");
    void shutdown("SIGINT");

    expect(server.close).toHaveBeenCalledTimes(1);
  });

  it("exits with 1 and says why when the server cannot be closed", async () => {
    const { shutdown, exit, logError, releaseResources } = setup("fails");

    await shutdown("SIGTERM");

    expect(exit).toHaveBeenCalledWith(1);
    expect(logError).toHaveBeenCalledWith("Shutdown failed", expect.any(Error));
    expect(releaseResources).not.toHaveBeenCalled();
  });

  it("exits with 1 and says why when the database connections cannot be released", async () => {
    const { shutdown, exit, logError } = setup("closes", async () => {
      throw new Error("pool is stuck");
    });

    await shutdown("SIGTERM");

    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(1);
    expect(logError).toHaveBeenCalledWith("Shutdown failed", expect.any(Error));
  });
});

describe("shutdownTimeoutMs", () => {
  it("is 10 seconds when nothing is set", () => {
    expect(shutdownTimeoutMs({})).toBe(10_000);
  });

  it("uses SHUTDOWN_TIMEOUT_MS when it is a positive whole number", () => {
    expect(shutdownTimeoutMs({ SHUTDOWN_TIMEOUT_MS: "2500" })).toBe(2500);
  });

  it.each([["0"], ["-5"], ["1.5"], ["soon"], [""]])("falls back to 10 seconds for %p", (value) => {
    expect(shutdownTimeoutMs({ SHUTDOWN_TIMEOUT_MS: value })).toBe(10_000);
  });
});
