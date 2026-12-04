import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ThemeToggle from "./ThemeToggle";

describe("ThemeToggle", () => {
  afterEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.theme;
  });

  it("is a toggle button named Dark mode, not pressed in the light theme", () => {
    render(<ThemeToggle />);

    const button = screen.getByRole("button", { name: "Dark mode" });
    expect(button.getAttribute("aria-pressed")).toBe("false");
  });

  it("is pressed when the saved theme is dark", () => {
    localStorage.setItem("theme", "dark");

    render(<ThemeToggle />);

    expect(
      screen
        .getByRole("button", { name: "Dark mode" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("switches the page to dark when pressed, and back to light when pressed again", async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);
    const button = screen.getByRole("button", { name: "Dark mode" });

    await user.click(button);

    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(document.documentElement.dataset.theme).toBe("dark");

    await user.click(button);

    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(document.documentElement.dataset.theme).toBe("light");
  });
});
