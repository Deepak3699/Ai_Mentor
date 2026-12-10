import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import CourseLearningOutcomes from "../components/CourseLearningOutcomes";

afterEach(cleanup);

describe("course learning outcomes", () => {
  it("shows supplied goals and derives module progress from completed lessons", () => {
    const openLesson = vi.fn();
    render(
      <CourseLearningOutcomes
        goals={["Build React interfaces", { text: "Manage component state" }]}
        modules={[
          {
            id: "module-1",
            title: "React basics",
            lessons: [
              { id: 101, title: "Components" },
              { id: 102, title: "State" },
              { id: 103, title: "Props" },
            ],
          },
        ]}
        completedLessons={[{ lessonId: 101 }, { lessonId: "102" }, { lessonId: 101 }]}
        onOpenLesson={openLesson}
      />,
    );

    expect(screen.getByText("Build React interfaces")).toBeTruthy();
    expect(screen.getByText("Manage component state")).toBeTruthy();
    expect(screen.getByText("2 of 3 lessons")).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "React basics progress" }).value).toBe(2);
    fireEvent.click(screen.getByRole("button", { name: "Continue module" }));
    expect(openLesson).toHaveBeenCalledWith(103);
  });

  it("shows explicit empty states without inventing goals or milestones", () => {
    render(
      <CourseLearningOutcomes
        goals={[]}
        modules={[{ id: "empty-module", title: "Empty module", lessons: [] }]}
      />,
    );

    expect(
      screen.getByText("Learning outcomes haven't been added for this course yet."),
    ).toBeTruthy();
    expect(screen.getByText("Course milestones aren't available yet.")).toBeTruthy();
    expect(screen.queryByText(/Understand core concepts|Build real-world projects/)).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("links milestone cards to course sections for learners who are not enrolled", () => {
    render(
      <CourseLearningOutcomes
        modules={[{ id: "module-1", title: "Foundations", lessons: [{ id: 101 }] }]}
      />,
    );

    expect(screen.getByRole("link", { name: "View module" }).getAttribute("href")).toBe(
      "#course-module-0",
    );
  });
});
