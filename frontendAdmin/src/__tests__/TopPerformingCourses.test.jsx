import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import TopPerformingCourses from "../components/dashboard/TopPerformingCourses";

const mockCallApi = vi.fn();

vi.mock("../utils/api", () => ({
  callApi: (...args) => mockCallApi(...args),
}));

const renderCard = () =>
  render(
    <MemoryRouter>
      <TopPerformingCourses />
    </MemoryRouter>,
  );

describe("TopPerformingCourses", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    document.body.innerHTML = "";
  });

  it("ranks courses by enrollment share and links View All to /courses", async () => {
    mockCallApi.mockImplementation((endpoint) => {
      if (endpoint === "/admin/courses") {
        return Promise.resolve({
          success: true,
          data: [
            { id: 1, title: "Python For AI", category: "AI" },
            { id: 2, title: "React.js Masterclass", category: "Frontend" },
            { id: 3, title: "Node.js Backend", category: "Backend" },
          ],
        });
      }
      if (endpoint === "/admin/enrollments?type=list") {
        return Promise.resolve({
          success: true,
          data: [
            { courseId: 2 },
            { courseId: 2 },
            { courseId: 2 },
            { courseId: 1 },
            { courseId: 1 },
            { courseId: 3 },
          ],
        });
      }
      return Promise.resolve({ success: true, data: [] });
    });

    renderCard();

    await waitFor(() => {
      expect(screen.getByText("React.js Masterclass")).toBeTruthy();
    });

    const viewAllLink = screen.getByRole("link", { name: /view all/i });
    expect(viewAllLink.getAttribute("href")).toBe("/courses");

    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0].textContent).toContain("React.js Masterclass");
    expect(items[0].textContent).toContain("3 Enrollments");
    expect(items[0].textContent).toContain("50%");
    expect(items[1].textContent).toContain("Python For AI");
    expect(items[1].textContent).toContain("33.3%");
    expect(items[2].textContent).toContain("Node.js Backend");
    expect(items[2].textContent).toContain("1 Enrollment");
    expect(items[2].textContent).toContain("16.7%");
  });

  it("renders empty state when no courses exist", async () => {
    mockCallApi.mockResolvedValue({ success: true, data: [] });

    renderCard();

    await waitFor(() => {
      expect(screen.getByText("No courses available yet")).toBeTruthy();
    });
  });

  it("renders error state when fetching courses fails", async () => {
    mockCallApi.mockRejectedValue(new Error("Network failure"));

    renderCard();

    await waitFor(() => {
      expect(screen.getByText(/Failed to load course rankings: Network failure/i)).toBeTruthy();
    });
  });
});
