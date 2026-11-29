import { jest } from "@jest/globals";
import { apiFetch, onSessionEnded } from "./http";

function mockFetch(status: number) {
  const response = { ok: status < 400, status, json: async () => ({}) };
  const fetchMock = jest.fn(async (_url: string, _init?: RequestInit) => response);
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return { fetchMock, response };
}

describe("apiFetch", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("makes the request as given and returns the answer unchanged", async () => {
    const { fetchMock, response } = mockFetch(200);

    const res = await apiFetch("/api/comparison?month=2026-09", { method: "GET" });

    expect(fetchMock).toHaveBeenCalledWith("/api/comparison?month=2026-09", { method: "GET" });
    expect(res).toBe(response);
  });

  it("tells the listener when the server answers 401, and still returns the answer", async () => {
    const { response } = mockFetch(401);
    const listener = jest.fn();
    const stop = onSessionEnded(listener);

    const res = await apiFetch("/api/comparison");

    expect(listener).toHaveBeenCalledTimes(1);
    expect(res).toBe(response);
    stop();
  });

  it.each([[200], [400], [403], [404], [500], [502]])("says nothing for a %i", async (status) => {
    mockFetch(status);
    const listener = jest.fn();
    const stop = onSessionEnded(listener);

    await apiFetch("/api/comparison");

    expect(listener).not.toHaveBeenCalled();
    stop();
  });

  it("tells every listener", async () => {
    mockFetch(401);
    const first = jest.fn();
    const second = jest.fn();
    const stopFirst = onSessionEnded(first);
    const stopSecond = onSessionEnded(second);

    await apiFetch("/api/comparison");

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
    stopFirst();
    stopSecond();
  });

  it("tells a listener nothing once it has stopped", async () => {
    mockFetch(401);
    const listener = jest.fn();
    const stop = onSessionEnded(listener);
    stop();

    await apiFetch("/api/comparison");

    expect(listener).not.toHaveBeenCalled();
  });

  it("does not stop for a network failure: the error goes to the caller", async () => {
    globalThis.fetch = jest.fn(async () => {
      throw new Error("network down");
    }) as unknown as typeof fetch;
    const listener = jest.fn();
    const stop = onSessionEnded(listener);

    await expect(apiFetch("/api/comparison")).rejects.toThrow("network down");

    expect(listener).not.toHaveBeenCalled();
    stop();
  });

  it("calls fetch with the URL alone when no options were given", async () => {
    const { fetchMock } = mockFetch(200);

    await apiFetch("/api/comparison");

    expect(fetchMock).toHaveBeenCalledWith("/api/comparison");
  });
});
