import { after, afterEach, before, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.TEST_DB_DIALECT = "sqlite";

const { sequelize } = await import("../config/db.js");

const dialect = sequelize.getDialect();
const host = sequelize.config?.host;
if (dialect !== "sqlite" || (host && host !== "localhost" && host !== "127.0.0.1")) {
  throw new Error(
    `Refusing to run destructive DB tests against non-SQLite or remote host (dialect=${dialect}, host=${host})`,
  );
}

const { default: User } = await import("../models/User.js");
const { default: CommunityPost } = await import("../models/CommunityPost.js");
const { default: Report } = await import("../models/Report.js");
const { default: Notification } = await import("../models/Notification.js");
const { default: AdminNotification } = await import("../models/AdminNotification.js");
const { deleteCommunityPost, moderateReport } =
  await import("../controllers/communityController.js");

const createResponse = () => {
  const state = { statusCode: 200, body: undefined };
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
    },
  };
};

let seqCounter = 0;

const seedPostAndReports = async () => {
  seqCounter += 1;
  const author = await User.create({
    name: `Author ${seqCounter}`,
    email: `author-${seqCounter}-${Date.now()}@example.com`,
    password: "hashed-password",
  });
  const reporter = await User.create({
    name: `Reporter ${seqCounter}`,
    email: `reporter-${seqCounter}-${Date.now()}@example.com`,
    password: "hashed-password",
  });

  const post = await CommunityPost.create({
    userId: author.id,
    type: "global",
    content: "Community post content",
  });

  const report = await Report.create({
    reporterId: reporter.id,
    postId: post.id,
    reason: "spam",
    description: "Spam post",
  });

  return { author, reporter, post, report };
};

before(async () => {
  await sequelize.authenticate();
  await sequelize.query("PRAGMA foreign_keys = ON;");
  await sequelize.sync({ force: true });
});

beforeEach(async () => {
  await AdminNotification.destroy({ where: {} });
  await Notification.destroy({ where: {} });
  await Report.destroy({ where: {} });
  await CommunityPost.destroy({ where: {} });
  await User.destroy({ where: {} });
});

afterEach(() => {
  mock.restoreAll();
});

after(async () => {
  await sequelize.close();
});

test("deleteCommunityPost deletes post and its reports atomically", async () => {
  const { author, post, report } = await seedPostAndReports();

  const { state, res } = createResponse();
  await deleteCommunityPost({ user: { id: author.id }, params: { id: post.id } }, res);

  assert.equal(state.statusCode, 200);
  assert.deepEqual(state.body, { message: "Post deleted successfully" });

  assert.equal(await Report.findByPk(report.id), null);
  assert.equal(await CommunityPost.findByPk(post.id), null);
});

test("deleteCommunityPost rolls back report deletion when post destroy fails", async () => {
  const { author, post, report } = await seedPostAndReports();

  mock.method(CommunityPost.prototype, "destroy", async () => {
    throw new Error("simulated post destroy failure");
  });

  const { state, res } = createResponse();
  await deleteCommunityPost({ user: { id: author.id }, params: { id: post.id } }, res);

  assert.equal(state.statusCode, 500);
  assert.equal(state.body.success, false);
  assert.equal(state.body.error.code, "INTERNAL_SERVER_ERROR");

  assert.ok(await Report.findByPk(report.id));
  assert.ok(await CommunityPost.findByPk(post.id));
});

test("moderateReport rolls back earlier post hide and report resolution when AdminNotification create fails", async () => {
  const { post, report } = await seedPostAndReports();

  mock.method(AdminNotification, "create", async () => {
    throw new Error("simulated admin notification failure");
  });

  const { state, res } = createResponse();
  await moderateReport(
    {
      method: "PUT",
      originalUrl: `/api/community/reports/${report.id}`,
      params: { reportId: report.id },
      body: { action: "hidden" },
    },
    res,
  );

  assert.equal(state.statusCode, 500);
  assert.equal(state.body.success, false);

  const persistedPost = await CommunityPost.findByPk(post.id);
  const persistedReport = await Report.findByPk(report.id);
  const notificationsCount = await Notification.count();

  assert.equal(persistedPost.hiddenAt, null);
  assert.equal(persistedReport.status, "pending");
  assert.equal(persistedReport.action, null);
  assert.equal(notificationsCount, 0);
});

test("moderateReport rolls back report resolution and post deletion when reporter notification creation fails", async () => {
  const { post, report } = await seedPostAndReports();

  mock.method(Notification, "create", async () => {
    throw new Error("simulated user notification failure");
  });

  const { state, res } = createResponse();
  await moderateReport(
    {
      method: "PUT",
      originalUrl: `/api/community/reports/${report.id}`,
      params: { reportId: report.id },
      body: { action: "deleted" },
    },
    res,
  );

  assert.equal(state.statusCode, 500);
  assert.equal(state.body.success, false);

  const persistedPost = await CommunityPost.findByPk(post.id);
  const persistedReport = await Report.findByPk(report.id);

  assert.ok(persistedPost);
  assert.ok(persistedReport);
  assert.equal(persistedReport.status, "pending");
  assert.equal(persistedReport.action, null);
  assert.equal(await AdminNotification.count(), 0);
});
