
import "@testing-library/jest-dom/vitest";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import DetailDrawer from "../components/DetailDrawer";

afterEach(() => {
  cleanup();
  document.body.style.overflow = "";
});

describe("DetailDrawer", () => {
  it("renders its title, description and content", () => {
    render(
      <DetailDrawer
        title="Course Details"
        description="Information about this course"
        onClose={vi.fn()}
      >
        <p>React Fundamentals</p>
      </DetailDrawer>,
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Course Details")).toBeInTheDocument();
    expect(
      screen.getByText("Information about this course"),
    ).toBeInTheDocument();
    expect(screen.getByText("React Fundamentals")).toBeInTheDocument();
  });

  it("focuses the close button when opened", () => {
    render(
      <DetailDrawer title="Details" onClose={vi.fn()}>
        <p>Content</p>
      </DetailDrawer>,
    );

    expect(
      screen.getByRole("button", { name: "Close details" }),
    ).toHaveFocus();
  });

  it("closes when Escape is pressed", () => {
    const onClose = vi.fn();

    render(
      <DetailDrawer title="Details" onClose={onClose}>
        <p>Content</p>
      </DetailDrawer>,
    );

    fireEvent.keyDown(document, { key: "Escape" });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes when the backdrop is clicked", () => {
    const onClose = vi.fn();

    render(
      <DetailDrawer title="Details" onClose={onClose}>
        <p>Content</p>
      </DetailDrawer>,
    );

    fireEvent.click(screen.getByRole("dialog").parentElement);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not close when the drawer content is clicked", () => {
    const onClose = vi.fn();

    render(
      <DetailDrawer title="Details" onClose={onClose}>
        <p>Content</p>
      </DetailDrawer>,
    );

    fireEvent.click(screen.getByRole("dialog"));

    expect(onClose).not.toHaveBeenCalled();
  });

  it("restores focus to the previously focused element when unmounted", () => {
    const trigger = document.createElement("button");

    trigger.textContent = "View details";
    document.body.appendChild(trigger);
    trigger.focus();

    const { unmount } = render(
      <DetailDrawer title="Details" onClose={vi.fn()}>
        <p>Content</p>
      </DetailDrawer>,
    );

    unmount();

    expect(trigger).toHaveFocus();

    trigger.remove();
  });

  it("blocks background interaction while the drawer is open", () => {
    render(
      <>
        <div data-testid="background-content">Background</div>

        <DetailDrawer title="Details" onClose={vi.fn()}>
          <button type="button">Drawer action</button>
        </DetailDrawer>
      </>,
    );

    const background = screen.getByTestId("background-content");
    const backgroundContainer = background.parentElement;

    expect(backgroundContainer).toHaveAttribute("aria-hidden", "true");
    expect(backgroundContainer.inert).toBe(true);
  });

  it("restores background interaction when the drawer unmounts", () => {
    const { unmount } = render(
      <>
        <div data-testid="background-content">Background</div>

        <DetailDrawer title="Details" onClose={vi.fn()}>
          <p>Drawer content</p>
        </DetailDrawer>
      </>,
    );

    const background = screen.getByTestId("background-content");
    const backgroundContainer = background.parentElement;

    expect(backgroundContainer).toHaveAttribute("aria-hidden", "true");

    unmount();

    expect(backgroundContainer).not.toHaveAttribute("aria-hidden");
    expect(backgroundContainer.inert).toBeUndefined();
  });

  it("keeps keyboard focus inside the drawer", () => {
    render(
      <DetailDrawer title="Details" onClose={vi.fn()}>
        <button type="button">Drawer action</button>
      </DetailDrawer>,
    );

    const closeButton = screen.getByRole("button", {
      name: "Close details",
    });

    const drawerAction = screen.getByRole("button", {
      name: "Drawer action",
    });

    expect(closeButton).toHaveFocus();

    fireEvent.keyDown(document, { key: "Tab" });
    drawerAction.focus();

    expect(drawerAction).toHaveFocus();

    fireEvent.keyDown(document, { key: "Tab" });

    expect(closeButton).toHaveFocus();

    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });

    expect(drawerAction).toHaveFocus();
  });

  it("moves focus back inside if focus escapes the drawer", () => {
    render(
      <>
        <button type="button" data-testid="background-button">
          Background button
        </button>

        <DetailDrawer title="Details" onClose={vi.fn()}>
          <p>Drawer content</p>
        </DetailDrawer>
      </>,
    );

    const closeButton = screen.getByRole("button", {
      name: "Close details",
    });

    const backgroundButton = screen.getByTestId("background-button");

    backgroundButton.focus();

    expect(closeButton).toHaveFocus();
  });

  it("locks background scrolling and restores body styles when unmounted", () => {
    document.body.style.overflow = "auto";
    document.body.style.position = "relative";

    const { unmount } = render(
      <DetailDrawer title="Details" onClose={vi.fn()}>
        <p>Content</p>
      </DetailDrawer>,
    );

    expect(document.body.style.overflow).toBe("hidden");
    expect(document.body.style.position).toBe("fixed");

    unmount();

    expect(document.body.style.overflow).toBe("auto");
    expect(document.body.style.position).toBe("relative");
  });
});
