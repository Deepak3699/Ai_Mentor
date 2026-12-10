import Course from "../models/Course.js";

/**
 * Shared course-access rules:
 * - Unauthenticated users are denied.
 * - `admin` and `superadmin` roles can access any published course.
 * - Free courses (`Number(course.priceValue) === 0`) are accessible to any authenticated user.
 * - Paid courses require a matching `courseId` in `user.purchasedCourses`.
 */
export const hasCourseEntitlement = (user, courseId, course = null) => {
  if (!user) return false;
  if (user.status && user.status !== "active") return false;
  if (user.role === "admin" || user.role === "superadmin") return true;
  if (course && Number(course.priceValue) === 0) return true;

  const targetId = Number(courseId);
  if (!Number.isInteger(targetId) || targetId <= 0) return false;

  return (user.purchasedCourses || []).some((entry) => Number(entry.courseId) === targetId);
};

/**
 * Database-backed course existence, publication, and access check.
 * Uses the standardized error envelope (`403` / `404`) without leaking details
 * of unpublished or inaccessible courses.
 */
export const authorizeCourseAccess = async (user, courseId) => {
  const numericCourseId = Number(courseId);

  if (!Number.isInteger(numericCourseId) || numericCourseId <= 0) {
    return {
      allowed: false,
      status: 404,
      error: {
        code: "NOT_FOUND",
        message: "Course not found",
        details: [],
      },
    };
  }

  const course = await Course.findByPk(numericCourseId);

  if (!course || course.status !== "published") {
    return {
      allowed: false,
      status: 404,
      error: {
        code: "NOT_FOUND",
        message: "Course not found",
        details: [],
      },
    };
  }

  if (!hasCourseEntitlement(user, numericCourseId, course)) {
    return {
      allowed: false,
      status: 403,
      error: {
        code: "FORBIDDEN",
        message: "Course not purchased",
        details: [],
      },
    };
  }

  return {
    allowed: true,
    courseId: numericCourseId,
    course,
  };
};
