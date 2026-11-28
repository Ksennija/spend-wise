import { jest } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ErrorMessage from "./ErrorMessage";

describe("ErrorMessage", () => {
  it("shows the message as an alert", () => {
    render(<ErrorMessage message="Something went wrong" />);

    expect(screen.getByRole("alert").textContent).toBe("Something went wrong");
  });

  it("has no Retry button when the page cannot try again", () => {
    render(<ErrorMessage message="Something went wrong" />);

    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows a Retry button after the message when the page can try again", () => {
    render(<ErrorMessage message="Something went wrong" onRetry={jest.fn()} />);

    const alert = screen.getByRole("alert");
    const retry = screen.getByRole("button", { name: "Retry" });
    expect(alert.compareDocumentPosition(retry) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("calls onRetry once when Retry is pressed", async () => {
    const onRetry = jest.fn();
    render(<ErrorMessage message="Something went wrong" onRetry={onRetry} />);

    await userEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("can be used with the keyboard", async () => {
    const onRetry = jest.fn();
    render(<ErrorMessage message="Something went wrong" onRetry={onRetry} />);

    await userEvent.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Retry" }));
    await userEvent.keyboard("{Enter}");

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("shows the message as text, never as HTML", () => {
    const { container } = render(<ErrorMessage message="<b>Evil</b>" />);

    expect(screen.getByRole("alert").textContent).toBe("<b>Evil</b>");
    expect(container.querySelector("b")).toBeNull();
  });
});
