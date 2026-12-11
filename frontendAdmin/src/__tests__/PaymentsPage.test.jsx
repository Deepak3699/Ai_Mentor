import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import PaymentsPage from "../pages/PaymentsPage.jsx";
import { callApi } from "../utils/api";

vi.mock("../utils/api", () => ({
  callApi: vi.fn(),
}));

vi.mock("jspdf", () => ({
  default: vi.fn().mockImplementation(() => ({
    setFontSize: vi.fn(),
    text: vi.fn(),
    save: vi.fn(),
  })),
}));

vi.mock("jspdf-autotable", () => ({
  default: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("PaymentsPage CSV export", () => {
  it("creates and revokes the Blob URL and removes the temporary anchor", async () => {
    const transactions = [
      {
        userName: "Test Student",
        courseTitle: "Java Basics",
        transactionId: "TXN001",
        purchaseDate: "2026-12-01",
        amount: 500,
        status: "Completed",
      },
    ];

    callApi.mockResolvedValue({
      success: true,
      summary: { totalAmount: 500, totalPayments: 1 },
      data: transactions,
      totalPages: 1,
    });

    const blobUrl = "blob:test-url";
    const createObjectURL = vi.fn(() => blobUrl);
    const revokeObjectURL = vi.fn();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: createObjectURL,
    });

    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: revokeObjectURL,
    });

    render(<PaymentsPage />);

    expect(await screen.findByText("Recent Transactions")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Export/i }));
    fireEvent.click(screen.getByRole("button", { name: /Download CSV/i }));

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith(blobUrl);
    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(document.querySelector('a[download="payments-report.csv"]')).toBeNull();
  });
});
