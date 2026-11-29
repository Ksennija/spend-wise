import { render, screen } from "@testing-library/react";
import Loading from "./Loading";

describe("Loading", () => {
  it("says Loading… and announces it as a status", () => {
    render(<Loading />);

    expect(screen.getByRole("status").textContent).toBe("Loading…");
  });

  it("says the same thing, announced, as a small note inside a card", () => {
    render(<Loading inline />);

    expect(screen.getByRole("status").textContent).toBe("Loading…");
  });

  it("can be silent, for a page that already has a status", () => {
    render(<Loading inline announce={false} />);

    expect(screen.getByText("Loading…")).not.toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("is plain text, so it adds no interactive element and no heading", () => {
    render(<Loading />);

    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });
});
