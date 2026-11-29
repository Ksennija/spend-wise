import { render, screen } from "@testing-library/react";
import Message from "./Message";

describe("Message", () => {
  it("shows its text", () => {
    render(<Message>No transactions yet</Message>);

    expect(screen.getByText("No transactions yet")).not.toBeNull();
  });

  it("is not announced unless asked to", () => {
    render(<Message>No transactions yet</Message>);

    expect(screen.queryByRole("status")).toBeNull();
  });

  it("is announced as a status when asked to", () => {
    render(<Message role="status">Loading…</Message>);

    expect(screen.getByRole("status").textContent).toBe("Loading…");
  });

  it("is plain text, so it adds no interactive element and no heading", () => {
    render(<Message>Nothing here</Message>);

    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });
});
