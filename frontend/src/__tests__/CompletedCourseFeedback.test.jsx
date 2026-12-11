import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import CompletedCourseFeedback from "../components/common/CompletedCourseFeedback.jsx";
import CourseCard from "../components/common/CourseCard.jsx";
import CourseCardMeta from "../components/common/CourseCardMeta.jsx";
import { getCourseCompletion, isEligibleForCompletedFeedback } from "../lib/courseFeedback.js";

const mockJsonResponse = (ok, data, status = ok ? 200 : 500) => ({
  ok,
  status,
  json: vi.fn().mockResolvedValue(data),
});

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("course completion & feedback eligibility helpers", () => {
  it("computes completion accurately from deduplicated completedLessons", () => {
    expect(
      getCourseCompletion({ lessonsCount: 3 }, { completedLessons: [{ lessonId: 1 }, "1", 2] }),
    ).toEqual({
      total: 3,
      completed: 2,
      percentage: 67,
      started: true,
      isCompleted: false,
    });

    expect(getCourseCompletion({ lessonsCount: 3 }, { completedLessons: [1, 2, 3, 4] })).toEqual({
      total: 3,
      completed: 4,
      percentage: 100,
      started: true,
      isCompleted: true,
    });

    expect(getCourseCompletion({ lessonsCount: 0 }, { completedLessons: [1] }).isCompleted).toBe(
      false,
    );
  });

  it("requires enrollment, completion, and auth token for completed-course feedback", () => {
    const user = {
      purchasedCourses: [{ courseId: 42, progress: { completedLessons: [1, 2] } }],
    };

    expect(isEligibleForCompletedFeedback({ user, courseId: 42, totalLessons: 2 })).toBe(true);
    expect(isEligibleForCompletedFeedback({ user, courseId: 42, totalLessons: 3 })).toBe(false);
    expect(isEligibleForCompletedFeedback({ user, courseId: 99, totalLessons: 2 })).toBe(false);
    expect(isEligibleForCompletedFeedback({ user: null, courseId: 42, totalLessons: 2 })).toBe(
      false,
    );
  });
});

describe("CompletedCourseFeedback component", () => {
  it("renders nothing and makes no API calls when learner is not eligible", () => {
    localStorage.setItem("token", "learner-jwt");
    globalThis.fetch = vi.fn();

    const { container } = render(
      <CompletedCourseFeedback courseId={7} courseTitle="React Fundamentals" eligible={false} />,
    );

    expect(container.firstChild).toBeNull();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("shows loading state then empty submission form when eligible with no prior review", async () => {
    localStorage.setItem("token", "learner-jwt");
    let resolveFetch;
    globalThis.fetch = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
    );

    render(<CompletedCourseFeedback courseId={7} courseTitle="React Fundamentals" eligible />);

    expect(screen.getByRole("status").textContent).toMatch(/Loading your feedback/i);

    resolveFetch(mockJsonResponse(true, { exists: false }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Rate 5 out of 5 stars" })).toBeTruthy();
    });
    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/courses/7/feedback/my"),
      expect.objectContaining({
        headers: expect.any(Headers),
      }),
    );
  });

  it("validates missing star rating before submitting and prevents POST call", async () => {
    localStorage.setItem("token", "learner-jwt");
    globalThis.fetch = vi.fn().mockResolvedValueOnce(mockJsonResponse(true, { exists: false }));

    render(<CompletedCourseFeedback courseId={7} courseTitle="React Fundamentals" eligible />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Submit feedback/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /Submit feedback/i }));

    expect(screen.getByRole("alert").textContent).toMatch(/select a rating between 1 and 5/i);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it("submits rating and optional review, updates state, and prevents duplicate form", async () => {
    localStorage.setItem("token", "learner-jwt");
    const onFeedbackChange = vi.fn();
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(true, { exists: false }))
      .mockResolvedValueOnce(
        mockJsonResponse(
          true,
          {
            message: "Review submitted!",
            feedback: {
              id: 101,
              rating: 4,
              review: "Very clear lessons.",
              createdAt: "2026-12-09T10:00:00.000Z",
            },
            avgRating: "4.0",
            totalReviews: 1,
          },
          201,
        ),
      );

    render(
      <CompletedCourseFeedback
        courseId={7}
        courseTitle="React Fundamentals"
        eligible
        onFeedbackChange={onFeedbackChange}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Rate 4 out of 5 stars" })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Rate 4 out of 5 stars" }));
    fireEvent.change(screen.getByLabelText(/Written feedback/i), {
      target: { value: "  Very clear lessons.  " },
    });
    fireEvent.click(screen.getByRole("button", { name: /Submit feedback/i }));

    await waitFor(() => {
      expect(screen.getByText("Very clear lessons.")).toBeTruthy();
    });

    expect(screen.getByText(/4 \/ 5/)).toBeTruthy();
    expect(screen.getByRole("status").textContent).toMatch(/Review submitted!/i);
    expect(screen.queryByRole("button", { name: /Submit feedback/i })).toBeNull();
    expect(onFeedbackChange).toHaveBeenCalledTimes(1);

    const postCall = globalThis.fetch.mock.calls[1];
    expect(postCall[0]).toContain("/api/courses/7/feedback");
    expect(postCall[1].method).toBe("POST");
    expect(JSON.parse(postCall[1].body)).toEqual({
      rating: 4,
      review: "Very clear lessons.",
    });
  });

  it("displays current learner's existing feedback and allows editing and deleting", async () => {
    localStorage.setItem("token", "learner-jwt");
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse(true, {
          exists: true,
          feedback: {
            id: 55,
            rating: 5,
            review: "Excellent pacing",
            createdAt: "2026-12-08T10:00:00.000Z",
          },
        }),
      )
      .mockResolvedValueOnce(
        mockJsonResponse(true, {
          message: "Review updated!",
          feedback: {
            id: 55,
            rating: 3,
            review: "Updated review note",
            createdAt: "2026-12-08T10:00:00.000Z",
          },
        }),
      )
      .mockResolvedValueOnce(mockJsonResponse(true, { message: "Review deleted" }));

    render(<CompletedCourseFeedback courseId={7} courseTitle="React Fundamentals" eligible />);

    await waitFor(() => {
      expect(screen.getByText("Excellent pacing")).toBeTruthy();
    });
    expect(screen.getByText(/5 \/ 5/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Edit feedback/i }));
    fireEvent.click(screen.getByRole("button", { name: "Rate 3 out of 5 stars" }));
    fireEvent.change(screen.getByLabelText(/Written feedback/i), {
      target: { value: "Updated review note" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Update feedback/i }));

    await waitFor(() => {
      expect(screen.getByText("Updated review note")).toBeTruthy();
    });
    expect(screen.getByText(/3 \/ 5/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Delete feedback/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Submit feedback/i })).toBeTruthy();
    });
    expect(screen.queryByText(/Review deleted/i)).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows accessible error and retry on initial load failure and preserves draft on submit error", async () => {
    localStorage.setItem("token", "learner-jwt");
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse(false, { message: "Feedback service unavailable" }, 503),
      )
      .mockResolvedValueOnce(mockJsonResponse(true, { exists: false }))
      .mockResolvedValueOnce(
        mockJsonResponse(false, { message: "You must be enrolled to leave a review." }, 403),
      );

    render(<CompletedCourseFeedback courseId={7} courseTitle="React Fundamentals" eligible />);

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toMatch(/Feedback service unavailable/i);
    });

    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Rate 5 out of 5 stars" })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Rate 5 out of 5 stars" }));
    fireEvent.change(screen.getByLabelText(/Written feedback/i), {
      target: { value: "Keep my draft" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Submit feedback/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toMatch(/enrolled to leave a review/i);
    });
    expect(screen.getByLabelText(/Written feedback/i).value).toBe("Keep my draft");
  });
});

describe("CourseCard & CourseCardMeta completed-course feedback integration", () => {
  it("renders learner feedback controls on completed CourseCard only when authenticated", async () => {
    localStorage.setItem("token", "learner-jwt");
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse(true, {
          exists: true,
          feedback: {
            id: 9,
            rating: 4,
            review: "Solid course",
            createdAt: "2026-12-09T09:00:00.000Z",
          },
        }),
      )
      .mockResolvedValueOnce(mockJsonResponse(true, { message: "Review deleted" }));

    render(
      <MemoryRouter>
        <CourseCard
          course={{
            id: 7,
            title: "React Fundamentals",
            category: "Development",
            level: "Beginner",
            lessonsCount: 2,
          }}
          progress={{ completedLessons: [1, 2] }}
        />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/4 \/ 5/)).toBeTruthy();
    });
    expect(screen.getByText("Solid course")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Delete feedback/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Rate completed course/i })).toBeTruthy();
    });
    expect(screen.queryByText(/Review deleted/i)).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("never shows fabricated 4.5 rating when CourseCardMeta has 0 reviews", async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce(
      mockJsonResponse(true, {
        avgRating: "0.0",
        totalReviews: 0,
        breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
        reviews: [],
      }),
    );

    render(<CourseCardMeta courseId={99} variant="dark" />);

    await waitFor(() => {
      expect(screen.getByText("No ratings")).toBeTruthy();
    });
    expect(screen.queryByText("4.5")).toBeNull();
  });

  it("hides learner feedback on CourseCard when unauthenticated or course is incomplete", () => {
    globalThis.fetch = vi.fn();

    render(
      <MemoryRouter>
        <CourseCard
          course={{
            id: 7,
            title: "React Fundamentals",
            category: "Development",
            level: "Beginner",
            lessonsCount: 2,
          }}
          progress={{ completedLessons: [1, 2] }}
        />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("region", { name: /Your course feedback/i })).toBeNull();

    localStorage.setItem("token", "learner-jwt");
    cleanup();

    render(
      <MemoryRouter>
        <CourseCard
          course={{
            id: 7,
            title: "React Fundamentals",
            category: "Development",
            level: "Beginner",
            lessonsCount: 2,
          }}
          progress={{ completedLessons: [1] }}
        />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("region", { name: /Your course feedback/i })).toBeNull();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
