import { jest } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import YearSelect from "./YearSelect";

describe("YearSelect", () => {
  it("lists the years, with the current one chosen", () => {
    render(
      <YearSelect years={[2026, 2025]} current={2025} onSelect={() => {}} />,
    );

    const select = screen.getByLabelText("Year") as HTMLSelectElement;
    expect(Array.from(select.options).map((option) => option.text)).toEqual([
      "2026",
      "2025",
    ]);
    expect(select.value).toBe("2025");
  });

  it("reports the year the user chooses, as a number", async () => {
    const onSelect = jest.fn();
    render(
      <YearSelect years={[2026, 2025]} current={2026} onSelect={onSelect} />,
    );

    await userEvent.selectOptions(screen.getByLabelText("Year"), "2025");

    expect(onSelect).toHaveBeenCalledWith(2025);
  });
});
