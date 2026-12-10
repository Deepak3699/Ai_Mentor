import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Toast from "../components/Toast.jsx";

const mocks = vi.hoisted(() => ({
  useToast: vi.fn(),
}));

vi.mock("../context/ToastContext", () => ({
  useToast: mocks.useToast,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Toast", () => {
  it("renders the success message", () => {
    mocks.useToast.mockReturnValue({
      toasts: [{ id: 1, message: "Status updated", type: "success" }],
      dismiss: vi.fn(),
    });

    render(<Toast />);

    expect(screen.getByText("Status updated")).toBeTruthy();
  });

  it("calls the undo action and dismisses the toast", () => {
    const onUndo = vi.fn();
    const dismiss = vi.fn();

    mocks.useToast.mockReturnValue({
      toasts: [
        {
          id: 2,
          message: "Account status updated",
          type: "success",
          action: { label: "Undo", onClick: onUndo },
        },
      ],
      dismiss,
    });

    render(<Toast />);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));

    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(dismiss).toHaveBeenCalledWith(2);
  });
});
