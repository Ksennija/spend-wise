import { formatMoney, formatSignedMoney } from "./money";

describe("formatMoney", () => {
  it("formats cents in the currency, with thousands separators", () => {
    expect(formatMoney(320000, "EUR")).toBe("€3,200.00");
    expect(formatMoney(99229, "USD")).toBe("$992.29");
  });

  it("shows a minus for a negative amount and nothing for a positive one", () => {
    expect(formatMoney(-1200, "EUR")).toBe("-€12.00");
    expect(formatMoney(1200, "EUR")).toBe("€12.00");
  });

  it("shows zero without a sign", () => {
    expect(formatMoney(0, "EUR")).toBe("€0.00");
  });
});

describe("formatSignedMoney", () => {
  it("shows a plus for money in and a minus for money out", () => {
    expect(formatSignedMoney(220771, "EUR")).toBe("+€2,207.71");
    expect(formatSignedMoney(-1200, "EUR")).toBe("-€12.00");
  });

  it("shows zero without a sign", () => {
    expect(formatSignedMoney(0, "EUR")).toBe("€0.00");
  });
});
