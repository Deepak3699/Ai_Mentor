import { Course, AdminNotification } from "../models/index.js";
import { sequelize } from "../config/db.js";

export const COURSE_STATUSES = ["published", "disabled", "deleted"];

// Which status a course may move to from each status. A request for the
// status the course already has is treated as a harmless no-op.
export const ALLOWED_TRANSITIONS = {
  published: ["disabled", "deleted"],
  disabled: ["published", "deleted"],
  deleted: ["disabled"],
};

const SUPERADMIN_ROLE = "superadmin";

const STATUS_LABELS = {
  published: "Published",
  disabled: "Disabled",
  deleted: "Soft Deleted",
};

export class CourseStateError extends Error {
  constructor(status, message, code) {
    super(message);
    this.name = "CourseStateError";
    this.status = status;
    this.code = code;
  }
}

const defaultNotify = (course, status) =>
  AdminNotification.create({
    title: `Course ${STATUS_LABELS[status] || status}`,
    message: `"${course.title}" has been set to ${STATUS_LABELS[status] || status}.`,
    type: "course",
    unread: true,
  });

const parseExpectedUpdatedAt = (value) => {
  if (value === undefined || value === null || value === "") return null;
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) {
    throw new CourseStateError(
      400,
      "expectedUpdatedAt must be a valid date",
      "INVALID_EXPECTED_UPDATED_AT",
    );
  }
  return time;
};

/**
 * Change a course's status safely.
 *
 * - The status is validated and the transition is checked against
 *   ALLOWED_TRANSITIONS on the server.
 * - The course row is read with a row lock inside a transaction, so two
 *   concurrent requests are processed one after the other and each one
 *   validates against the state the previous one left behind.
 * - If the caller sends `expectedUpdatedAt` (the updatedAt it last saw) and the
 *   course has changed since, the request is rejected with 409 instead of
 *   silently overwriting the newer state.
 * - The notification is sent only after the transaction has committed.
 */
export const changeCourseStatus = async (
  { courseId, status, actorRole, expectedUpdatedAt },
  { database = sequelize, CourseModel = Course, notify = defaultNotify } = {},
) => {
  if (!status || !COURSE_STATUSES.includes(status)) {
    throw new CourseStateError(
      400,
      `Invalid status. Must be one of: ${COURSE_STATUSES.join(", ")}`,
      "INVALID_STATUS",
    );
  }

  if (status === "deleted" && actorRole !== SUPERADMIN_ROLE) {
    throw new CourseStateError(403, "Only superadmin can soft-delete courses", "FORBIDDEN");
  }

  const expectedTime = parseExpectedUpdatedAt(expectedUpdatedAt);

  const result = await database.transaction(async (transaction) => {
    const course = await CourseModel.findByPk(courseId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!course) {
      throw new CourseStateError(404, "Course not found", "COURSE_NOT_FOUND");
    }

    if (expectedTime !== null && new Date(course.updatedAt).getTime() !== expectedTime) {
      throw new CourseStateError(
        409,
        "Course was changed by someone else. Reload and try again.",
        "STALE_UPDATE",
      );
    }

    if (course.status === status) {
      return { course, changed: false };
    }

    if (!(ALLOWED_TRANSITIONS[course.status] || []).includes(status)) {
      throw new CourseStateError(
        409,
        `Cannot change course status from '${course.status}' to '${status}'`,
        "INVALID_TRANSITION",
      );
    }

    if (course.status === "deleted" && actorRole !== SUPERADMIN_ROLE) {
      throw new CourseStateError(403, "Only superadmin can restore deleted courses", "FORBIDDEN");
    }

    course.status = status;
    await course.save({ transaction });
    return { course, changed: true };
  });

  // The transaction has committed here. Notify only now, and never let a
  // notification failure turn a successful change into an error.
  if (result.changed) {
    try {
      await notify(result.course, status);
    } catch (error) {
      console.error("Notification error:", error?.message);
    }
  }

  return result;
};
