import { useCallback, useEffect, useId, useState } from "react";
import { AlertCircle, CheckCircle2, Edit3, Send, Star, Trash2 } from "lucide-react";
import {
  deleteCourseFeedback,
  getMyCourseFeedback,
  MAX_FEEDBACK_REVIEW_LENGTH,
  submitCourseFeedback,
  validateFeedbackInput,
} from "../../lib/courseFeedback.js";
import { getErrorMessage } from "../../lib/errorHandling.js";

const STAR_LABELS = ["", "Poor", "Fair", "Good", "Very Good", "Excellent"];

function RatingPicker({ rating, onSelect, disabled, compact = false }) {
  return (
    <div
      className="flex flex-wrap items-center gap-x-2 gap-y-1"
      role="group"
      aria-label="Course star rating"
    >
      <div className="flex shrink-0 items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((value) => {
          const selected = value <= rating;
          return (
            <button
              key={value}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(value)}
              aria-label={`Rate ${value} out of 5 stars`}
              aria-pressed={rating === value}
              className={`rounded-md ${compact ? "p-0.5" : "p-1"} transition-colors focus-visible:outline-2 focus-visible:outline-blue-500 disabled:opacity-50 ${
                selected
                  ? "text-amber-500 hover:text-amber-400"
                  : "text-slate-300 hover:text-amber-400 dark:text-slate-600"
              }`}
            >
              <Star
                className={`${compact ? "h-4 w-4" : "h-5 w-5"} ${selected ? "fill-current" : ""}`}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>
      {rating > 0 && (
        <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
          {STAR_LABELS[rating]}
        </span>
      )}
    </div>
  );
}

/**
 * Completed-course feedback form and personal rating summary for eligible learners.
 * Strictly displays only the signed-in learner's own feedback and matches the
 * `/api/courses/:courseId/feedback` contract (rating 1-5 + optional review text).
 */
export default function CompletedCourseFeedback({
  courseId,
  courseTitle = "",
  eligible = false,
  compact = false,
  onFeedbackChange,
}) {
  const inputId = useId();
  const hasToken = typeof window !== "undefined" && Boolean(localStorage.getItem("token"));
  const canRender = Boolean(eligible && courseId && hasToken);

  const [myFeedback, setMyFeedback] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [draftRating, setDraftRating] = useState(0);
  const [draftReview, setDraftReview] = useState("");

  const loadFeedback = useCallback(async () => {
    if (!canRender) return;
    setLoading(true);
    setLoadError("");
    try {
      const existing = await getMyCourseFeedback(courseId);
      setMyFeedback(existing);
      setDraftRating(existing?.rating || 0);
      setDraftReview(existing?.review || "");
      setIsEditing(false);
    } catch (err) {
      setLoadError(getErrorMessage(err, "Failed to load your feedback"));
    } finally {
      setLoading(false);
    }
  }, [canRender, courseId]);

  useEffect(() => {
    loadFeedback();
  }, [loadFeedback]);

  if (!canRender) {
    return null;
  }

  const startEdit = () => {
    setDraftRating(myFeedback?.rating || 0);
    setDraftReview(myFeedback?.review || "");
    setActionError("");
    setStatusMessage("");
    setIsEditing(true);
  };

  const cancelEdit = () => {
    setDraftRating(myFeedback?.rating || 0);
    setDraftReview(myFeedback?.review || "");
    setActionError("");
    setIsEditing(false);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setActionError("");
    setStatusMessage("");

    const check = validateFeedbackInput({ rating: draftRating, review: draftReview });
    if (!check.valid) {
      setActionError(check.error);
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitCourseFeedback(courseId, {
        rating: check.rating,
        review: check.review,
      });
      const savedFeedback = result?.feedback || {
        rating: check.rating,
        review: check.review,
        createdAt: myFeedback?.createdAt || new Date().toISOString(),
      };
      setMyFeedback(savedFeedback);
      setDraftRating(savedFeedback.rating);
      setDraftReview(savedFeedback.review || "");
      setIsEditing(false);
      setStatusMessage(result?.message || (myFeedback ? "Review updated!" : "Review submitted!"));
      onFeedbackChange?.(savedFeedback);
    } catch (err) {
      setActionError(getErrorMessage(err, "Failed to submit feedback"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    setActionError("");
    setStatusMessage("");
    setDeleting(true);
    try {
      await deleteCourseFeedback(courseId);
      setMyFeedback(null);
      setDraftRating(0);
      setDraftReview("");
      setIsEditing(false);
      setStatusMessage("");
      onFeedbackChange?.(null);
    } catch (err) {
      setActionError(getErrorMessage(err, "Failed to delete feedback"));
    } finally {
      setDeleting(false);
    }
  };

  const shellClasses = compact
    ? "mt-3 border-t border-border pt-3 text-xs"
    : "mt-4 rounded-2xl border border-border bg-card p-5 shadow-sm";

  return (
    <section
      className={shellClasses}
      aria-label={courseTitle ? `Course feedback for ${courseTitle}` : "Course feedback"}
    >
      {!compact && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-main">Course Feedback</h2>
            <p className="text-xs text-muted">
              {myFeedback
                ? "Your submitted rating and feedback for this completed course."
                : "Share a rating and optional comment for this completed course."}
            </p>
          </div>
          {myFeedback && !isEditing && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Submitted
            </span>
          )}
        </div>
      )}

      {statusMessage && (
        <p
          role="status"
          aria-live="polite"
          className="mb-2 flex items-start gap-1.5 text-xs font-medium leading-snug text-emerald-600 break-words dark:text-emerald-400"
        >
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </p>
      )}

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-red-600 break-words dark:text-red-400"
        >
          <span className="flex items-start gap-1.5">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{loadError}</span>
          </span>
          <button
            type="button"
            onClick={loadFeedback}
            className="shrink-0 font-semibold underline hover:no-underline"
          >
            Retry
          </button>
        </div>
      )}

      {loading && (
        <p role="status" aria-live="polite" className="text-xs text-muted">
          Loading your feedback...
        </p>
      )}

      {!loading && !loadError && actionError && (
        <p
          role="alert"
          className="mb-2 flex items-start gap-1.5 text-xs font-medium leading-snug text-red-600 break-words dark:text-red-400"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </p>
      )}

      {!loading && !loadError && myFeedback && !isEditing && (
        <div className={compact ? "space-y-2" : "rounded-xl bg-canvas-alt p-4 space-y-2"}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-0.5 text-amber-500" aria-hidden="true">
                {[1, 2, 3, 4, 5].map((value) => (
                  <Star
                    key={value}
                    className={`h-3.5 w-3.5 ${value <= myFeedback.rating ? "fill-current" : "text-slate-300 dark:text-slate-600"}`}
                  />
                ))}
              </div>
              <span className="text-xs font-bold text-main">{myFeedback.rating} / 5</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={startEdit}
                disabled={deleting}
                aria-label="Edit feedback"
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-500/10 dark:text-blue-400"
              >
                <Edit3 className="h-3 w-3" aria-hidden="true" />
                Edit
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                aria-label="Delete feedback"
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-500/10 disabled:opacity-50 dark:text-red-400"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>

          {myFeedback.review ? (
            <p className="break-words text-xs leading-relaxed text-muted">{myFeedback.review}</p>
          ) : (
            <p className="text-xs italic text-muted">No written review added.</p>
          )}
        </div>
      )}

      {!loading && !loadError && (!myFeedback || isEditing) && (
        <>
          {compact && !myFeedback && !isEditing ? (
            <button
              type="button"
              onClick={startEdit}
              className="inline-flex items-center gap-1.5 font-semibold text-amber-600 hover:underline dark:text-amber-400"
            >
              <Star className="h-3.5 w-3.5" aria-hidden="true" />
              Rate completed course
            </button>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3" noValidate>
              <div>
                <p className="mb-1.5 text-xs font-semibold text-main">Your rating *</p>
                <RatingPicker
                  rating={draftRating}
                  compact={compact}
                  onSelect={(value) => {
                    setDraftRating(value);
                    if (actionError) setActionError("");
                  }}
                  disabled={submitting}
                />
              </div>

              <div>
                <label htmlFor={inputId} className="mb-1.5 block text-xs font-semibold text-main">
                  Written feedback <span className="font-normal text-muted">(optional)</span>
                </label>
                <textarea
                  id={inputId}
                  value={draftReview}
                  onChange={(e) => setDraftReview(e.target.value)}
                  rows={compact ? 2 : 3}
                  maxLength={MAX_FEEDBACK_REVIEW_LENGTH}
                  disabled={submitting}
                  placeholder="Share what helped most or what could be improved..."
                  className="w-full rounded-xl border border-border bg-canvas-alt px-3 py-2 text-xs sm:text-sm text-main placeholder:text-muted focus:border-blue-500 focus:outline-none disabled:opacity-50"
                />
                <p className="mt-1 text-right text-[11px] text-muted tabular-nums">
                  {draftReview.length}/{MAX_FEEDBACK_REVIEW_LENGTH}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className={`inline-flex items-center gap-1.5 rounded-lg bg-[#3867D6] font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50 ${
                    compact ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-xs"
                  }`}
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  {submitting ? "Saving..." : myFeedback ? "Update feedback" : "Submit feedback"}
                </button>
                {(myFeedback || compact) && (
                  <button
                    type="button"
                    onClick={cancelEdit}
                    disabled={submitting}
                    className={`rounded-lg border border-border font-semibold text-muted hover:text-main ${
                      compact ? "px-3 py-1.5 text-xs" : "px-3 py-2 text-xs"
                    }`}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          )}
        </>
      )}
    </section>
  );
}
