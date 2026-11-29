import { render, screen } from "@testing-library/react";
import Pill from "./Pill";

describe("Pill", () => {
  it("shows its text", () => {
    render(<Pill>November 2026</Pill>);

    expect(screen.getByText("November 2026")).not.toBeNull();
  });

  it("is plain text, so it adds no interactive element and no heading", () => {
    render(<Pill>November 2026</Pill>);

    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });
});
