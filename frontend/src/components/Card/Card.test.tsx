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

  it("is named after its title, as a region", () => {
    render(
      <Card title="All transactions">
        <p>Something inside</p>
      </Card>,
    );

    expect(screen.getByRole("region", { name: "All transactions" })).not.toBeNull();
  });

  it("is not a region without a title, because it has no name", () => {
    render(
      <Card>
        <p>Something inside</p>
      </Card>,
    );

    expect(screen.queryByRole("region")).toBeNull();
  });

  it("can be an article, named after its title", () => {
    render(
      <Card title="Recent transactions" as="article">
        <p>Something inside</p>
      </Card>,
    );

    expect(screen.getByRole("article", { name: "Recent transactions" })).not.toBeNull();
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("shows something on the right of the heading", () => {
    render(
      <Card title="All transactions" aside={<span>3 transactions</span>}>
        <p>Something inside</p>
      </Card>,
    );

    expect(screen.getByText("3 transactions")).not.toBeNull();
    expect(screen.getByRole("region", { name: "All transactions" })).not.toBeNull();
  });

  it("does not show the aside without a title", () => {
    render(
      <Card aside={<span>3 transactions</span>}>
        <p>Something inside</p>
      </Card>,
    );

    expect(screen.queryByText("3 transactions")).toBeNull();
  });

  it("keeps a class the page gives it", () => {
    render(
      <Card title="Recent transactions" className="placed">
        <p>Something inside</p>
      </Card>,
    );

    expect(screen.getByRole("region", { name: "Recent transactions" }).classList.contains("placed")).toBe(true);
  });

  it("gives two cards their own names", () => {
    render(
      <>
        <Card title="First">
          <p>One</p>
        </Card>
        <Card title="Second">
          <p>Two</p>
        </Card>
      </>,
    );

    expect(screen.getByRole("region", { name: "First" })).not.toBeNull();
    expect(screen.getByRole("region", { name: "Second" })).not.toBeNull();
  });
});
