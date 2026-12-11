import { apiFetch } from "./api.js";
import { getErrorMessage } from "./errorHandling.js";

export const MAX_FEEDBACK_REVIEW_LENGTH = 1000;
export const FEEDBACK_UPDATED_EVENT = "courseFeedbackUpdated";

/**
 * Counts unique completed lesson IDs across legacy primitive IDs and object records.
 */
export function countCompletedLessons(progress) {
  const entries = Array.isArray(progress?.completedLessons) ? progress.completedLessons : [];
  return new Set(
    entries
      .map((lesson) => (typeof lesson === "object" && lesson !== null ? lesson.lessonId : lesson))
      .filter((id) => id != null && id !== "")
      .map(String),
  ).size;
}

/**
 * Computes canonical lesson totals, percentage, and completion flag for a course.
 */
export function getCourseCompletion(course, progress) {
  const legacyCount = String(course?.lessons ?? "")
    .split(" of ")
    .pop();
  const parsedCount = Number(course?.lessonsCount ?? Number.parseInt(legacyCount, 10));
  const total = Number.isFinite(parsedCount) && parsedCount > 0 ? parsedCount : 0;
  const completed = countCompletedLessons(progress);
  const started = completed > 0 || progress?.currentLesson != null;
  const percentage = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0;
  const isCompleted = total > 0 && completed >= total;

  return { total, completed, percentage, started, isCompleted };
}

/**
 * Checks whether a learner is enrolled in a given course ID.
 */
export function hasCourseEnrollment(user, courseId) {
  if (!user || !Array.isArray(user.purchasedCourses) || courseId == null) return false;
  return user.purchasedCourses.some((item) => String(item?.courseId) === String(courseId));
}

/**
 * Determines whether the learner is enrolled and has completed all lessons.
 */
export function isEligibleForCompletedFeedback({ user, courseId, totalLessons }) {
  if (!hasCourseEnrollment(user, courseId)) return false;
  const entry = user.purchasedCourses.find((item) => String(item?.courseId) === String(courseId));
  return getCourseCompletion({ lessonsCount: totalLessons }, entry?.progress).isCompleted;
}

/**
 * Normalizes rating/review submission fields to match the backend API contract.
 */
export function validateFeedbackInput({ rating, review }) {
  const parsedRating = Number(rating);
  if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
    return { valid: false, error: "Please select a rating between 1 and 5 stars." };
  }
  const trimmedReview = typeof review === "string" ? review.trim() : "";
  if (trimmedReview.length > MAX_FEEDBACK_REVIEW_LENGTH) {
    return {
      valid: false,
      error: `Written feedback must be ${MAX_FEEDBACK_REVIEW_LENGTH} characters or less.`,
    };
  }
  return { valid: true, rating: parsedRating, review: trimmedReview };
}

async function parseApiJson(res, fallbackMessage) {
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const message = getErrorMessage(
      { response: { status: res.status, data: json } },
      fallbackMessage,
    );
    const err = new Error(message);
    err.status = res.status;
    err.data = json;
    throw err;
  }
  return json;
}

function notifyFeedbackUpdated(courseId) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(FEEDBACK_UPDATED_EVENT, { detail: { courseId } }));
  }
}

/**
 * Fetches aggregate ratings and public reviews for a course.
 */
export async function getCourseFeedback(courseId) {
  const res = await apiFetch(`/api/courses/${courseId}/feedback`);
  return parseApiJson(res, "Failed to load course feedback");
}

/**
 * Fetches only the signed-in learner's existing feedback for a course.
 */
export async function getMyCourseFeedback(courseId) {
  const res = await apiFetch(`/api/courses/${courseId}/feedback/my`);
  const json = await parseApiJson(res, "Failed to load your feedback");
  return json?.exists ? json.feedback || null : null;
}

/**
 * Submits or updates (upsert via POST) the signed-in learner's rating and review.
 */
export async function submitCourseFeedback(courseId, { rating, review }) {
  const check = validateFeedbackInput({ rating, review });
  if (!check.valid) {
    throw new Error(check.error);
  }
  const res = await apiFetch(`/api/courses/${courseId}/feedback`, {
    method: "POST",
    body: JSON.stringify({ rating: check.rating, review: check.review }),
  });
  const json = await parseApiJson(res, "Failed to submit feedback");
  notifyFeedbackUpdated(courseId);
  return json;
}

/**
 * Deletes the signed-in learner's feedback for a course.
 */
export async function deleteCourseFeedback(courseId) {
  const res = await apiFetch(`/api/courses/${courseId}/feedback`, {
    method: "DELETE",
  });
  const json = await parseApiJson(res, "Failed to delete feedback");
  notifyFeedbackUpdated(courseId);
  return json;
}
