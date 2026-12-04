import { jest } from "@jest/globals";
import { act, renderHook } from "@testing-library/react";
import { useTheme } from "./useTheme";

type Listener = () => void;

// A system setting that tests can switch. jsdom has no matchMedia.
function mockSystem(dark: boolean) {
  const listeners = new Set<Listener>();
  const query = {
    matches: dark,
    addEventListener: (_type: string, listener: Listener) =>
      listeners.add(listener),
    removeEventListener: (_type: string, listener: Listener) =>
      listeners.delete(listener),
  };
  window.matchMedia = jest.fn(
    () => query,
  ) as unknown as typeof window.matchMedia;
  return {
    change(nextDark: boolean) {
      query.matches = nextDark;
      act(() => listeners.forEach((listener) => listener()));
    },
  };
}

describe("useTheme", () => {
  afterEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.theme;
    // @ts-expect-error back to jsdom's own state, which has no matchMedia
    delete window.matchMedia;
    jest.restoreAllMocks();
  });

  it("is light when nothing is chosen and the system cannot tell", () => {
    const { result } = renderHook(() => useTheme());

    expect(result.current.theme).toBe("light");
  });

  it("follows the system when nothing is chosen, and sets no data-theme", () => {
    mockSystem(true);

    const { result } = renderHook(() => useTheme());

    expect(result.current.theme).toBe("dark");
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it("follows the system when it changes, until the user chooses", () => {
    const system = mockSystem(false);
    const { result } = renderHook(() => useTheme());

    system.change(true);
    expect(result.current.theme).toBe("dark");

    act(() => result.current.toggle());
    expect(result.current.theme).toBe("light");
    system.change(true);
    expect(result.current.theme).toBe("light");
  });

  it("lets a saved choice win over the system", () => {
    mockSystem(true);
    localStorage.setItem("theme", "light");

    const { result } = renderHook(() => useTheme());

    expect(result.current.theme).toBe("light");
  });

  it("ignores a saved value that is not a theme", () => {
    localStorage.setItem("theme", "purple");

    const { result } = renderHook(() => useTheme());

    expect(result.current.theme).toBe("light");
  });

  it("toggles, sets data-theme on the page and saves the choice", () => {
    const { result } = renderHook(() => useTheme());

    act(() => result.current.toggle());

    expect(result.current.theme).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem("theme")).toBe("dark");

    act(() => result.current.toggle());

    expect(result.current.theme).toBe("light");
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(localStorage.getItem("theme")).toBe("light");
  });

  it("still works when storage is blocked", () => {
    jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });

    const { result } = renderHook(() => useTheme());
    act(() => result.current.toggle());

    expect(result.current.theme).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
  });
});
