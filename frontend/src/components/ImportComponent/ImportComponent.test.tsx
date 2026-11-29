import { jest } from "@jest/globals";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ImportComponent from "./ImportComponent";

function mockFetchResponse(status: number, body: unknown) {
  const fetchMock = jest.fn(async (_url: string, _init?: RequestInit) => ({
    ok: status < 400,
    status,
    json: async () => body,
  }));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

const CSV = new File(["Booking date;Amount"], "export.csv", { type: "text/csv" });

async function chooseAndImport(file: File = CSV) {
  await userEvent.upload(screen.getByLabelText(/csv file/i), file);
  await userEvent.click(screen.getByRole("button", { name: /import/i }));
}

describe("ImportComponent", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("uploads the chosen file and shows the summary", async () => {
    const fetchMock = mockFetchResponse(200, {
      code: "imported",
      imported: 36,
      duplicates: 0,
      rejected: [],
    });

    render(<ImportComponent />);
    await chooseAndImport();

    const status = await screen.findByRole("status");
    expect(status.textContent).toBe("36 imported, 0 duplicates skipped, 0 rows rejected");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("list")).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/transactions/import",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("lists the rejected rows with their row numbers and reasons", async () => {
    mockFetchResponse(200, {
      code: "imported",
      imported: 2,
      duplicates: 1,
      rejected: [
        { row: 3, reason: "invalid-date" },
        { row: 4, reason: "invalid-amount" },
        { row: 5, reason: "invalid-currency" },
        { row: 6, reason: "empty-description" },
      ],
    });

    render(<ImportComponent />);
    await chooseAndImport();

    expect((await screen.findByRole("status")).textContent).toBe(
      "2 imported, 1 duplicates skipped, 4 rows rejected"
    );
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "Row 3: invalid date",
      "Row 4: invalid amount",
      "Row 5: invalid currency",
      "Row 6: empty description",
    ]);
  });

  it("shows a whole-file error as an alert", async () => {
    mockFetchResponse(400, {
      code: "missing-columns",
      message: "Missing required columns: Amount",
      missingColumns: ["Amount"],
    });

    render(<ImportComponent />);
    await chooseAndImport();

    expect((await screen.findByRole("alert")).textContent).toBe("Missing required columns: Amount");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows a generic error as an alert when the request fails", async () => {
    globalThis.fetch = jest.fn(async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;

    render(<ImportComponent />);
    await chooseAndImport();

    expect((await screen.findByRole("alert")).textContent).toBe("Something went wrong");
  });

  it("asks for a file without sending a request when none is chosen", async () => {
    const fetchMock = mockFetchResponse(200, { code: "imported", imported: 0, duplicates: 0, rejected: [] });

    render(<ImportComponent />);
    await userEvent.click(screen.getByRole("button", { name: /import/i }));

    expect((await screen.findByRole("alert")).textContent).toBe("Upload a CSV file");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("disables the button and clears the previous result while the upload is in flight", async () => {
    mockFetchResponse(400, { code: "invalid-file", message: "Upload a CSV file" });
    render(<ImportComponent />);
    await chooseAndImport();
    await screen.findByRole("alert");

    let finish: (value: unknown) => void = () => {};
    globalThis.fetch = jest.fn(
      (_url: string, _init?: RequestInit) =>
        new Promise((resolve) => {
          finish = resolve;
        })
    ) as unknown as typeof fetch;

    await userEvent.click(screen.getByRole("button", { name: /import/i }));

    expect((screen.getByRole("button", { name: /import/i }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();

    finish({
      ok: true,
      status: 200,
      json: async () => ({ code: "imported", imported: 1, duplicates: 0, rejected: [] }),
    });
    expect((await screen.findByRole("status")).textContent).toBe(
      "1 imported, 0 duplicates skipped, 0 rows rejected"
    );
    expect((screen.getByRole("button", { name: /import/i }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("calls onImported after a successful import", async () => {
    mockFetchResponse(200, { code: "imported", imported: 3, duplicates: 0, rejected: [] });
    const onImported = jest.fn();

    render(<ImportComponent onImported={onImported} />);
    await chooseAndImport();
    await screen.findByRole("status");

    expect(onImported).toHaveBeenCalledTimes(1);
  });

  it("does not call onImported when the import fails or no file is chosen", async () => {
    mockFetchResponse(400, { code: "missing-columns", message: "Missing required columns: Amount" });
    const onImported = jest.fn();

    render(<ImportComponent onImported={onImported} />);
    await userEvent.click(screen.getByRole("button", { name: /import/i }));
    await screen.findByRole("alert");
    await chooseAndImport();
    await screen.findByText("Missing required columns: Amount");

    expect(onImported).not.toHaveBeenCalled();
  });

  describe("a long list of rejected rows", () => {
    // Rows 2 to count + 1, as a real file has the header in row 1.
    const rejectedRows = (count: number) =>
      Array.from({ length: count }, (_, index) => ({ row: index + 2, reason: "invalid-amount" }));

    async function importWithRejected(count: number) {
      mockFetchResponse(200, { code: "imported", imported: 0, duplicates: 0, rejected: rejectedRows(count) });
      render(<ImportComponent />);
      await chooseAndImport();
      await screen.findByRole("status");
    }

    const items = () => within(screen.getByRole("list")).getAllByRole("listitem");

    it("lists all of them when there are 20, with no line about more", async () => {
      await importWithRejected(20);

      expect(items()).toHaveLength(20);
      expect(screen.queryByText(/more row/)).toBeNull();
    });

    it("lists the first 20 and says that 1 more is not listed, in the singular", async () => {
      await importWithRejected(21);

      expect(items()).toHaveLength(21);
      expect(items()[19]!.textContent).toBe("Row 21: invalid amount");
      expect(items()[20]!.textContent).toBe("and 1 more row");
    });

    it("lists the first 20 and says how many more are not listed, in the plural", async () => {
      await importWithRejected(25);

      const texts = items().map((item) => item.textContent);
      expect(texts).toHaveLength(21);
      expect(texts[0]).toBe("Row 2: invalid amount");
      expect(texts[19]).toBe("Row 21: invalid amount");
      expect(texts[20]).toBe("and 5 more rows");
    });

    it("keeps the total in the summary, which counts every rejected row", async () => {
      await importWithRejected(25);

      expect(screen.getByRole("status").textContent).toBe("0 imported, 0 duplicates skipped, 25 rows rejected");
    });

    it("puts only 21 lines on the page for a file where every row was rejected", async () => {
      await importWithRejected(5000);

      expect(items()).toHaveLength(21);
      expect(items()[20]!.textContent).toBe("and 4980 more rows");
    });
  });
});
