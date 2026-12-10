/**
 * Authorization rules for community posts.
 *
 * Pure functions with no database access, so the decisions can be unit tested.
 * The caller supplies the verified user (from the login token) and the user's
 * own database record; nothing here trusts identifiers sent by the client.
 */

export const ADMIN_ROLES = ["admin", "superadmin"];

/** Explicit admin exception: only the server-side role on the verified user counts. */
export const isAdminUser = (user) => ADMIN_ROLES.includes(user?.role);

/** Course ids the user has purchased, as unique numbers. */
export const getEnrolledCourseIds = (userRecord) => {
  const ids = (userRecord?.purchasedCourses || [])
    .map((course) => Number(course?.courseId ?? course?.id))
    .filter((id) => Number.isFinite(id));
  return [...new Set(ids)];
};

export const isEnrolledInCourse = (userRecord, courseId) => {
  const target = Number(courseId);
  if (!Number.isFinite(target)) return false;
  return getEnrolledCourseIds(userRecord).includes(target);
};

/**
 * Decide whether `user` may interact with `post`.
 *
 * Returns null when allowed, otherwise one of:
 *   "unauthenticated" - no verified user
 *   "not_found"       - no such post, or a hidden (moderated) post that a
 *                       non-admin must not be able to reach by id
 *   "not_enrolled"    - a course post and the user is not enrolled
 *
 * Admins bypass the enrollment and hidden-post rules.
 */
export const checkPostAccess = ({ user, userRecord, post, blockHidden = true }) => {
  if (!user) return "unauthenticated";
  if (!post) return "not_found";

  const admin = isAdminUser(user);
  if (admin) return null;

  if (blockHidden && post.hiddenAt) return "not_found";

  if (post.type === "course" && !isEnrolledInCourse(userRecord, post.courseId)) {
    return "not_enrolled";
  }

  return null;
};
