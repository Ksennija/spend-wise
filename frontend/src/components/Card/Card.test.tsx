import { render, screen } from "@testing-library/react";
import Card from "./Card";

describe("Card", () => {
  it("shows its content", () => {
    render(
      <Card>
        <p>Something inside</p>
      </Card>,
    );

    expect(screen.getByText("Something inside")).not.toBeNull();
  });

  it("shows the title as a level 2 heading", () => {
    render(
      <Card title="Monthly spending">
        <p>Something inside</p>
      </Card>,
    );

    expect(screen.getByRole("heading", { level: 2, name: "Monthly spending" })).not.toBeNull();
  });

  it("has no heading without a title", () => {
    render(
      <Card>
        <p>Something inside</p>
      </Card>,
    );

    expect(screen.queryByRole("heading")).toBeNull();
  });
});
