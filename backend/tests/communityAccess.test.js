import test from "node:test";
import assert from "node:assert/strict";
import {
  checkPostAccess,
  getEnrolledCourseIds,
  isAdminUser,
  isEnrolledInCourse,
} from "../utils/communityAccess.js";

const owner = { id: 1, role: "user" };
const otherLearner = { id: 2, role: "user" };
const admin = { id: 9, role: "admin" };
const superadmin = { id: 10, role: "superadmin" };

const enrolledIn = (...ids) => ({ purchasedCourses: ids.map((courseId) => ({ courseId })) });

const coursePost = { id: 100, userId: 1, type: "course", courseId: 5, hiddenAt: null };
const globalPost = { id: 101, userId: 1, type: "global", courseId: null, hiddenAt: null };

test("an unauthenticated request is rejected", () => {
  assert.equal(
    checkPostAccess({ user: undefined, userRecord: null, post: coursePost }),
    "unauthenticated",
  );
});

test("a missing post is reported as not found", () => {
  assert.equal(
    checkPostAccess({ user: owner, userRecord: enrolledIn(5), post: null }),
    "not_found",
  );
});

test("the owner, enrolled in the course, may interact with a course post", () => {
  assert.equal(checkPostAccess({ user: owner, userRecord: enrolledIn(5), post: coursePost }), null);
});

test("another learner who is not enrolled cannot interact with a course post", () => {
  assert.equal(
    checkPostAccess({ user: otherLearner, userRecord: enrolledIn(), post: coursePost }),
    "not_enrolled",
  );
});

test("enrollment in a different course does not grant access", () => {
  assert.equal(
    checkPostAccess({ user: otherLearner, userRecord: enrolledIn(7, 8), post: coursePost }),
    "not_enrolled",
  );
});

test("a user record with no purchases or no record at all is not enrolled", () => {
  assert.equal(
    checkPostAccess({ user: otherLearner, userRecord: {}, post: coursePost }),
    "not_enrolled",
  );
  assert.equal(
    checkPostAccess({ user: otherLearner, userRecord: null, post: coursePost }),
    "not_enrolled",
  );
});

test("an enrolled learner may interact with someone else's course post", () => {
  assert.equal(
    checkPostAccess({ user: otherLearner, userRecord: enrolledIn(5), post: coursePost }),
    null,
  );
});

test("global posts do not require enrollment", () => {
  assert.equal(
    checkPostAccess({ user: otherLearner, userRecord: enrolledIn(), post: globalPost }),
    null,
  );
});

test("course ids compare equal whether stored as numbers or strings", () => {
  assert.equal(isEnrolledInCourse({ purchasedCourses: [{ courseId: "5" }] }, 5), true);
  assert.equal(isEnrolledInCourse({ purchasedCourses: [{ id: 5 }] }, "5"), true);
  assert.equal(isEnrolledInCourse({ purchasedCourses: [{ courseId: 5 }] }, "abc"), false);
});

test("hidden posts are not found for learners, even the enrolled owner", () => {
  const hidden = { ...coursePost, hiddenAt: "2026-01-01T00:00:00.000Z" };
  assert.equal(
    checkPostAccess({ user: owner, userRecord: enrolledIn(5), post: hidden }),
    "not_found",
  );
});

test("blockHidden false lets an enrolled owner reach their own content", () => {
  const hidden = { ...coursePost, hiddenAt: "2026-01-01T00:00:00.000Z" };
  assert.equal(
    checkPostAccess({ user: owner, userRecord: enrolledIn(5), post: hidden, blockHidden: false }),
    null,
  );
});

test("admin and superadmin bypass enrollment and hidden-post rules", () => {
  const hidden = { ...coursePost, hiddenAt: "2026-01-01T00:00:00.000Z" };
  for (const user of [admin, superadmin]) {
    assert.equal(checkPostAccess({ user, userRecord: enrolledIn(), post: coursePost }), null);
    assert.equal(checkPostAccess({ user, userRecord: enrolledIn(), post: hidden }), null);
  }
});

test("only the verified server-side role grants the admin exception", () => {
  assert.equal(isAdminUser({ role: "admin" }), true);
  assert.equal(isAdminUser({ role: "superadmin" }), true);
  assert.equal(isAdminUser({ role: "user" }), false);
  assert.equal(isAdminUser({ isAdmin: true }), false);
  assert.equal(isAdminUser(undefined), false);
});

test("an unauthenticated request stays rejected even for a missing post", () => {
  assert.equal(checkPostAccess({ user: null, userRecord: null, post: null }), "unauthenticated");
});

test("getEnrolledCourseIds returns unique numbers and ignores junk", () => {
  const ids = getEnrolledCourseIds({
    purchasedCourses: [
      { courseId: 5 },
      { id: "6" },
      { courseId: "5" },
      { courseId: "x" },
      null,
      {},
    ],
  });
  assert.deepEqual(ids.sort(), [5, 6]);
  assert.deepEqual(getEnrolledCourseIds(null), []);
  assert.deepEqual(getEnrolledCourseIds({}), []);
});
