import { jest } from "@jest/globals";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import RegistrationPage from "./RegistrationPage";

function mockFetchResponse(status: number, body: unknown) {
  const fetchMock = jest.fn(async (_url: string, _init?: RequestInit) => ({
    ok: status < 400,
    status,
    json: async () => body,
  }));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

function renderPage(onRegistered: () => void = jest.fn()) {
  render(
    <MemoryRouter>
      <RegistrationPage onRegistered={onRegistered} />
    </MemoryRouter>
  );
}

async function fillAndSubmit(email: string, password: string) {
  await userEvent.type(screen.getByLabelText(/email/i), email);
  await userEvent.type(screen.getByLabelText(/password/i), password);
  await userEvent.click(screen.getByRole("button", { name: /sign up/i }));
}

describe("RegistrationPage", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("calls onRegistered after registering with a valid, unused email and a valid password, and shows no message of its own", async () => {
    const fetchMock = mockFetchResponse(201, {
      code: "registered",
      message: "The registration is succeeded",
    });
    const onRegistered = jest.fn();

    renderPage(onRegistered);
    await fillAndSubmit("newuser@example.com", "ValidPass123");

    await waitFor(() => expect(onRegistered).toHaveBeenCalledTimes(1));
    // The sign-in page that follows says that the account was created.
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/register",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("shows the error as an alert when the email is already registered", async () => {
    mockFetchResponse(409, {
      code: "email-taken",
      message: "Email already registered",
    });

    renderPage();
    await fillAndSubmit("taken@example.com", "ValidPass123");

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("Email already registered");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows a generic error as an alert when the request fails", async () => {
    globalThis.fetch = jest.fn(async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;

    renderPage();
    await fillAndSubmit("newuser@example.com", "ValidPass123");

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("Something went wrong");
  });

  it("disables the button and clears the previous message while the request is in flight", async () => {
    mockFetchResponse(409, {
      code: "email-taken",
      message: "Email already registered",
    });
    const onRegistered = jest.fn();
    renderPage(onRegistered);
    await fillAndSubmit("taken@example.com", "ValidPass123");
    await screen.findByRole("alert");

    let finish: (value: unknown) => void = () => {};
    onRegistered.mockClear();
    const fetchMock = jest.fn(
      (_url: string, _init?: RequestInit) =>
        new Promise((resolve) => {
          finish = resolve;
        })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await userEvent.click(screen.getByRole("button", { name: /sign up/i }));

    expect(
      (screen.getByRole("button", { name: /sign up/i }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();

    finish({
      ok: true,
      status: 201,
      json: async () => ({
        code: "registered",
        message: "The registration is succeeded",
      }),
    });
    await waitFor(() => expect(onRegistered).toHaveBeenCalledTimes(1));
    expect(
      (screen.getByRole("button", { name: /sign up/i }) as HTMLButtonElement)
        .disabled
    ).toBe(false);
  });

  it("shows the SpendWise logo above the card as a link to the home page", () => {
    renderPage();

    const link = screen.getByRole("link", { name: "SpendWise" });
    expect(link.getAttribute("href")).toBe("/");
  });

  it("links to the sign in page", () => {
    renderPage();

    const link = screen.getByRole("link", { name: "Sign in" });
    expect(link.getAttribute("href")).toBe("/signin");
  });

  it("has a Close link to the home page", () => {
    renderPage();

    const link = screen.getByRole("link", {
      name: "Close and go back to the home page",
    });
    expect(link.getAttribute("href")).toBe("/");
  });

  it("sets autocomplete on the fields and keeps the page heading", () => {
    renderPage();

    expect(screen.getByLabelText(/email/i).getAttribute("autocomplete")).toBe(
      "email"
    );
    expect(
      screen.getByLabelText(/password/i).getAttribute("autocomplete")
    ).toBe("new-password");
    expect(
      screen.getByRole("heading", { level: 1, name: "Sign up" })
    ).not.toBeNull();
  });

  it("shows the rule for the password under its field, and ties it to the field for screen readers", () => {
    renderPage();

    const password = screen.getByLabelText(/password/i);
    const hint = document.getElementById(
      password.getAttribute("aria-describedby") ?? ""
    );
    expect(hint?.textContent).toBe("At least 8 characters");
  });

  it("says what is wrong with the password, not just that it is invalid", async () => {
    mockFetchResponse(400, {
      code: "invalid-password",
      message: "Invalid password",
    });

    renderPage();
    await fillAndSubmit("newuser@example.com", "short");

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Use a password of at least 8 characters."
    );
  });

  it("says what is wrong with the email, not just that it is invalid", async () => {
    mockFetchResponse(400, { code: "invalid-email", message: "Invalid email" });

    renderPage();
    await fillAndSubmit("a@b", "ValidPass123"); // the browser lets this through; the server answers

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Enter a valid email address."
    );
  });
});
