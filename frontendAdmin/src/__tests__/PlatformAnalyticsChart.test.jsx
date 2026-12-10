import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import PlatformAnalyticsChart from "../components/dashboard/PlatformAnalyticsChart.jsx";
import DashboardPage from "../pages/DashboardPage.jsx";
import * as api from "../utils/api.js";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("PlatformAnalyticsChart", () => {
  it("renders heading, segmented metric tabs, and default Users axis labels", () => {
    render(<PlatformAnalyticsChart />);

    expect(screen.getByText("Platform Analytics")).toBeTruthy();

    const usersTab = screen.getByRole("tab", { name: "Users" });
    const enrollmentsTab = screen.getByRole("tab", { name: "Enrollments" });
    const revenueTab = screen.getByRole("tab", { name: "Revenue" });

    expect(usersTab.getAttribute("aria-selected")).toBe("true");
    expect(usersTab.className).toContain("bg-blue-600");
    expect(enrollmentsTab.getAttribute("aria-selected")).toBe("false");
    expect(revenueTab.getAttribute("aria-selected")).toBe("false");

    expect(screen.getByText("0k")).toBeTruthy();
    expect(screen.getByText("8k")).toBeTruthy();
    expect(screen.getByText("Oct 15")).toBeTruthy();
    expect(screen.getByText("Oct 19")).toBeTruthy();
    expect(screen.getByText("Oct 21")).toBeTruthy();
  });

  it("displays vertical dashed crosshair and tooltip pill on hover and hides on leave", () => {
    render(<PlatformAnalyticsChart />);

    expect(screen.queryByTestId("chart-tooltip")).toBeNull();
    expect(screen.queryByTestId("chart-crosshair")).toBeNull();

    const oct19Point = screen.getByTestId("chart-point-4");
    fireEvent.mouseEnter(oct19Point);

    expect(screen.getByTestId("chart-tooltip").textContent).toBe("6.8k Users");
    expect(screen.getByTestId("chart-crosshair")).toBeTruthy();

    const svg = screen.getByRole("img", { name: "Users trend chart" });
    fireEvent.mouseLeave(svg);

    expect(screen.queryByTestId("chart-tooltip")).toBeNull();
    expect(screen.queryByTestId("chart-crosshair")).toBeNull();
  });

  it("switches tabs to Enrollments and Revenue and updates scale and tooltip formatting", () => {
    render(<PlatformAnalyticsChart />);

    const enrollmentsTab = screen.getByRole("tab", { name: "Enrollments" });
    fireEvent.click(enrollmentsTab);

    expect(enrollmentsTab.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("4k")).toBeTruthy();

    fireEvent.mouseEnter(screen.getByTestId("chart-point-4"));
    expect(screen.getByTestId("chart-tooltip").textContent).toBe("3.1k Enrollments");

    const revenueTab = screen.getByRole("tab", { name: "Revenue" });
    fireEvent.click(revenueTab);

    expect(revenueTab.getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByTestId("chart-tooltip")).toBeNull();
    expect(screen.getByText("₹0")).toBeTruthy();
    expect(screen.getByText("₹4L")).toBeTruthy();

    fireEvent.mouseEnter(screen.getByTestId("chart-point-4"));
    expect(screen.getByTestId("chart-tooltip").textContent).toBe("₹3.6L Revenue");
  });
});

describe("DashboardPage integration", () => {
  it("replaces Platform Insights Coming Soon placeholder with PlatformAnalyticsChart", async () => {
    vi.spyOn(api, "callApi").mockResolvedValueOnce({
      success: true,
      data: {
        totalUsers: 12548,
        totalCourses: 48,
        totalEnrollments: 18620,
        totalRevenue: 480000,
      },
    });

    const { container } = render(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByText("Platform Analytics")).toBeTruthy();
    });

    expect(screen.queryByText(/Platform Insights Coming Soon/i)).toBeNull();
    expect(container.querySelector(".lg\\:col-span-8")).toBeTruthy();
  });
});
