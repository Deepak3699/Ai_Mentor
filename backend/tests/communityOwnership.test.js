import { after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { Op } from "sequelize";

process.env.NODE_ENV = "test";

const { default: CommunityPost } = await import("../models/CommunityPost.js");
const { default: User } = await import("../models/User.js");
const { default: Report } = await import("../models/Report.js");
const { default: AdminNotification } = await import("../models/AdminNotification.js");
const community = await import("../controllers/communityController.js");

const originals = {
  postFindAndCountAll: CommunityPost.findAndCountAll,
  postFindByPk: CommunityPost.findByPk,
  userFindByPk: User.findByPk,
  userFindAll: User.findAll,
  reportFindOne: Report.findOne,
  reportCreate: Report.create,
  adminNotificationCreate: AdminNotification.create,
};

const response = () => {
  const state = { statusCode: 200, body: undefined, headers: {} };
  return {
    state,
    res: {
      status(code) {
        state.statusCode = code;
        return this;
      },
      json(body) {
        state.body = body;
        return this;
      },
      set(name, value) {
        state.headers[name] = value;
        return this;
      },
    },
  };
};

// A course post (course 5) written by "author". `saves` counts database writes.
const makePost = (overrides = {}) => ({
  id: "p1",
  type: "course",
  courseId: 5,
  userId: "author",
  hiddenAt: null,
  likes: [],
  dislikes: [],
  replies: [],
  saves: 0,
  changed() {},
  async save() {
    this.saves += 1;
  },
  ...overrides,
});

const learner = { id: "u1", name: "Learner", role: "user" };
const admin = { id: "a1", name: "Admin", role: "admin" };
const superadmin = { id: "s1", name: "Super", role: "superadmin" };

let userLookups;
const enrolledIn = (...courseIds) => {
  User.findByPk = async () => {
    userLookups += 1;
    return { purchasedCourses: courseIds.map((courseId) => ({ courseId })) };
  };
};

beforeEach(() => {
  userLookups = 0;
  CommunityPost.findAndCountAll = async () => ({ count: 0, rows: [] });
  CommunityPost.findByPk = async () => null;
  User.findByPk = async () => {
    userLookups += 1;
    return null;
  };
  User.findAll = async () => [];
  Report.findOne = async () => null;
  Report.create = async () => {
    throw new Error("unexpected report create");
  };
  AdminNotification.create = async () => ({});
});

after(() => {
  CommunityPost.findAndCountAll = originals.postFindAndCountAll;
  CommunityPost.findByPk = originals.postFindByPk;
  User.findByPk = originals.userFindByPk;
  User.findAll = originals.userFindAll;
  Report.findOne = originals.reportFindOne;
  Report.create = originals.reportCreate;
  AdminNotification.create = originals.adminNotificationCreate;
});

const ENROLLMENT_MESSAGE =
  "You must be enrolled in this course to interact with its community posts";

// ---------------------------------------------------------------- like / dislike

test("like: an unauthenticated request is rejected before any lookup", async () => {
  let lookups = 0;
  CommunityPost.findByPk = async () => {
    lookups += 1;
    return makePost();
  };
  const { state, res } = response();

  await community.likeCommunityPost({ params: { id: "p1" } }, res);

  assert.equal(state.statusCode, 401);
  assert.equal(lookups, 0);
});

test("like: a learner who is not enrolled in the course is refused and nothing is saved", async () => {
  const post = makePost();
  CommunityPost.findByPk = async () => post;
  enrolledIn(7);
  const { state, res } = response();

  await community.likeCommunityPost({ user: learner, params: { id: "p1" } }, res);

  assert.equal(state.statusCode, 403);
  assert.equal(state.body.error.message, ENROLLMENT_MESSAGE);
  assert.equal(post.saves, 0);
  assert.deepEqual(post.likes, []);
});

test("like: an enrolled learner can like another learner's course post", async () => {
  const post = makePost();
  CommunityPost.findByPk = async () => post;
  enrolledIn(5);
  const { state, res } = response();

  await community.likeCommunityPost({ user: learner, params: { id: "p1" } }, res);

  assert.equal(state.statusCode, 200);
  assert.deepEqual(post.likes, [{ userId: "u1" }]);
  assert.equal(post.saves, 1);
});

test("like: a hidden course post is not found for a learner", async () => {
  const post = makePost({ hiddenAt: "2026-01-01T00:00:00.000Z" });
  CommunityPost.findByPk = async () => post;
  enrolledIn(5);
  const { state, res } = response();

  await community.likeCommunityPost({ user: learner, params: { id: "p1" } }, res);

  assert.equal(state.statusCode, 404);
  assert.equal(post.saves, 0);
});

test("like: admin and superadmin keep access without enrollment and without a user lookup", async () => {
  for (const user of [admin, superadmin]) {
    const post = makePost();
    CommunityPost.findByPk = async () => post;
    userLookups = 0;
    const { state, res } = response();

    await community.likeCommunityPost({ user, params: { id: "p1" } }, res);

    assert.equal(state.statusCode, 200);
    assert.equal(post.saves, 1);
    assert.equal(userLookups, 0);
  }
});

test("like: global posts need no enrollment", async () => {
  const post = makePost({ type: "global", courseId: null });
  CommunityPost.findByPk = async () => post;
  const { state, res } = response();

  await community.likeCommunityPost({ user: learner, params: { id: "p1" } }, res);

  assert.equal(state.statusCode, 200);
  assert.deepEqual(post.likes, [{ userId: "u1" }]);
});

test("dislike: refused without enrollment, allowed with it, not found when hidden", async () => {
  let post = makePost();
  CommunityPost.findByPk = async () => post;

  enrolledIn(7);
  let outcome = response();
  await community.dislikeCommunityPost({ user: learner, params: { id: "p1" } }, outcome.res);
  assert.equal(outcome.state.statusCode, 403);
  assert.equal(post.saves, 0);

  enrolledIn(5);
  outcome = response();
  await community.dislikeCommunityPost({ user: learner, params: { id: "p1" } }, outcome.res);
  assert.equal(outcome.state.statusCode, 200);
  assert.deepEqual(post.dislikes, [{ userId: "u1" }]);

  post = makePost({ hiddenAt: "2026-01-01T00:00:00.000Z" });
  outcome = response();
  await community.dislikeCommunityPost({ user: learner, params: { id: "p1" } }, outcome.res);
  assert.equal(outcome.state.statusCode, 404);
  assert.equal(post.saves, 0);
});

// ---------------------------------------------------------------- report

test("report: a learner who is not enrolled cannot report a course post", async () => {
  CommunityPost.findByPk = async () => makePost();
  enrolledIn(7);
  const { state, res } = response();

  await community.reportContent(
    { user: learner, params: { id: "p1" }, body: { reason: "spam" } },
    res,
  );

  // Report.create throws if it is reached, so a 403 proves it was not.
  assert.equal(state.statusCode, 403);
  assert.equal(
    state.body.error.message,
    "You must be enrolled in this course to report its content",
  );
});

test("report: a hidden post is not found for a learner", async () => {
  CommunityPost.findByPk = async () => makePost({ hiddenAt: "2026-01-01T00:00:00.000Z" });
  enrolledIn(5);
  const { state, res } = response();

  await community.reportContent(
    { user: learner, params: { id: "p1" }, body: { reason: "spam" } },
    res,
  );

  assert.equal(state.statusCode, 404);
});

test("report: an enrolled learner can report someone else's course post", async () => {
  CommunityPost.findByPk = async () => makePost();
  enrolledIn(5);
  let created;
  Report.create = async (data) => {
    created = data;
    return { id: "rep1", ...data };
  };
  const { state, res } = response();

  await community.reportContent(
    { user: learner, params: { id: "p1" }, body: { reason: "spam" } },
    res,
  );

  assert.equal(state.statusCode, 201);
  assert.equal(created.reporterId, "u1");
  assert.equal(created.postId, "p1");
});

// ---------------------------------------------------------------- reply edit / delete

const replyOwnedBy = (userId) => ({ id: "r1", userId, text: "original" });

test("edit reply: a learner who is no longer enrolled cannot change their reply", async () => {
  const post = makePost({ replies: [replyOwnedBy("u1")] });
  CommunityPost.findByPk = async () => post;
  enrolledIn(7);
  const { state, res } = response();

  await community.editReply(
    { user: learner, params: { id: "p1", replyId: "r1" }, body: { text: "changed" } },
    res,
  );

  assert.equal(state.statusCode, 403);
  assert.equal(post.replies[0].text, "original");
  assert.equal(post.saves, 0);
});

test("edit reply: the enrolled owner of the reply can change it", async () => {
  const post = makePost({ replies: [replyOwnedBy("u1")] });
  CommunityPost.findByPk = async () => post;
  enrolledIn(5);
  const { state, res } = response();

  await community.editReply(
    { user: learner, params: { id: "p1", replyId: "r1" }, body: { text: "changed" } },
    res,
  );

  assert.equal(state.statusCode, 200);
  assert.equal(post.replies[0].text, "changed");
});

test("edit reply: an enrolled learner cannot change another learner's reply", async () => {
  const post = makePost({ replies: [replyOwnedBy("someone-else")] });
  CommunityPost.findByPk = async () => post;
  enrolledIn(5);
  const { state, res } = response();

  await community.editReply(
    { user: learner, params: { id: "p1", replyId: "r1" }, body: { text: "changed" } },
    res,
  );

  assert.equal(state.statusCode, 403);
  assert.equal(post.replies[0].text, "original");
});

test("edit reply: a reply id that belongs to a different post is not found", async () => {
  const post = makePost({ replies: [] });
  CommunityPost.findByPk = async () => post;
  enrolledIn(5);
  const { state, res } = response();

  await community.editReply(
    { user: learner, params: { id: "p1", replyId: "reply-of-another-post" }, body: { text: "x" } },
    res,
  );

  assert.equal(state.statusCode, 404);
  assert.equal(post.saves, 0);
});

test("delete reply: refused without enrollment, allowed for the enrolled owner", async () => {
  const post = makePost({ replies: [replyOwnedBy("u1")] });
  CommunityPost.findByPk = async () => post;

  enrolledIn(7);
  let outcome = response();
  await community.deleteReply({ user: learner, params: { id: "p1", replyId: "r1" } }, outcome.res);
  assert.equal(outcome.state.statusCode, 403);
  assert.equal(post.replies.length, 1);

  enrolledIn(5);
  outcome = response();
  await community.deleteReply({ user: learner, params: { id: "p1", replyId: "r1" } }, outcome.res);
  assert.equal(outcome.state.statusCode, 200);
  assert.equal(post.replies.length, 0);
});

test("delete reply: an enrolled learner cannot delete another learner's reply", async () => {
  const post = makePost({ replies: [replyOwnedBy("someone-else")] });
  CommunityPost.findByPk = async () => post;
  enrolledIn(5);
  const { state, res } = response();

  await community.deleteReply({ user: learner, params: { id: "p1", replyId: "r1" } }, res);

  assert.equal(state.statusCode, 403);
  assert.equal(post.replies.length, 1);
});

// ---------------------------------------------------------------- course-posts listing

test("course posts listing: a learner only sees the courses they are enrolled in", async () => {
  enrolledIn(1, 2);
  let options;
  CommunityPost.findAndCountAll = async (value) => {
    options = value;
    return { count: 1, rows: [{ id: "p1", likes: [] }] };
  };
  const { state, res } = response();

  await community.getAllCoursePosts({ user: learner, query: {} }, res);

  assert.equal(state.statusCode, 200);
  assert.equal(options.where.type, "course");
  assert.equal(options.where.hiddenAt, null);
  assert.deepEqual([...options.where.courseId[Op.in]].sort(), [1, 2]);
});

test("course posts listing: a learner with no courses gets an empty list without querying posts", async () => {
  enrolledIn();
  CommunityPost.findAndCountAll = async () => {
    throw new Error("posts must not be queried for a learner with no courses");
  };
  const { state, res } = response();

  await community.getAllCoursePosts({ user: learner, query: {} }, res);

  assert.equal(state.statusCode, 200);
  assert.deepEqual(state.body, []);
  assert.equal(state.headers["X-Total-Count"], 0);
});

test("course posts listing: admin and superadmin see every course without a user lookup", async () => {
  for (const user of [admin, superadmin]) {
    let options;
    CommunityPost.findAndCountAll = async (value) => {
      options = value;
      return { count: 0, rows: [] };
    };
    userLookups = 0;
    const { state, res } = response();

    await community.getAllCoursePosts({ user, query: {} }, res);

    assert.equal(state.statusCode, 200);
    assert.equal("courseId" in options.where, false);
    assert.equal(userLookups, 0);
  }
});
