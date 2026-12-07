import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import RecommendedForYou from "../components/RecommendedForYou";

const mockApiFetch = vi.fn();

vi.mock("../lib/api", () => ({
  apiFetch: (...args) => mockApiFetch(...args),
}));

const renderComponent = () =>
  render(
    <MemoryRouter>
      <RecommendedForYou />
    </MemoryRouter>,
  );

describe("RecommendedForYou", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.setItem("token", "test-token");
  });

  afterEach(() => {
    cleanup();
    document.body.innerHTML = "";
    window.localStorage.clear();
  });

  it("renders recommended courses with grounded reasons and preview links", async () => {
    mockApiFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        recommendations: [
          {
            id: 42,
            title: "Advanced React",
            category: "Web Development",
            lessons: "12 lessons",
            level: "Intermediate",
            priceValue: 499,
            reason: "Matches your interest in Web Development",
          },
        ],
      }),
    });

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText("Advanced React")).toBeTruthy();
    });

    expect(screen.getByText("Matches your interest in Web Development")).toBeTruthy();
    expect(screen.getByRole("link", { name: /view course/i }).getAttribute("href")).toBe(
      "/course-preview/42",
    );
  });

  it("renders empty state when no recommendations are returned", async () => {
    mockApiFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ recommendations: [] }),
    });

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText("No new course recommendations available right now.")).toBeTruthy();
    });
  });

  it("renders error state and retries when Try again is clicked", async () => {
    mockApiFetch.mockRejectedValueOnce(new Error("Network error")).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        recommendations: [
          {
            id: 7,
            title: "Python For AI",
            category: "AI",
            priceValue: 0,
            reason: "Highly rated (4.8★)",
          },
        ],
      }),
    });

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText("Unable to load recommendations right now.")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /try again/i }));

    await waitFor(() => {
      expect(screen.getByText("Python For AI")).toBeTruthy();
    });
  });
});
