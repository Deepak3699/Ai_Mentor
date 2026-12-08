import { after, afterEach, before, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.TEST_DB_DIALECT = "sqlite";

const models = await import("../models/index.js");
const { Course, User, AdminNotification } = models;
const sequelize = Course.sequelize;

const dialect = sequelize.getDialect();
const host = sequelize.config?.host;
if (dialect !== "sqlite" || (host && host !== "localhost" && host !== "127.0.0.1")) {
  throw new Error(
    `Refusing to run destructive DB tests against non-SQLite or remote host (dialect=${dialect}, host=${host})`,
  );
}

const { deleteCourseHard } = await import("../controllers/courseController.js");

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

const makeReq = (id, query = {}) => ({
  id: "test-req-id",
  method: "DELETE",
  originalUrl: `/api/admin/courses/${id}`,
  admin: { id: "admin-1" },
  params: { id: String(id) },
  query,
});

let counter = 0;

const seedCourseWithUsers = async (enrolledCount = 2) => {
  counter += 1;
  const course = await Course.create({
    title: `Course ${counter}`,
    category: "Engineering",
    priceValue: 499,
    currency: "INR",
    status: "published",
  });

  const otherCourseId = course.id + 999;
  const users = [];

  for (let i = 0; i < enrolledCount; i += 1) {
    const user = await User.create({
      name: `Student ${counter}-${i + 1}`,
      email: `student-${counter}-${i + 1}-${Date.now()}@example.com`,
      purchasedCourses: [{ courseId: course.id }, { courseId: otherCourseId }],
    });
    users.push(user);
  }

  return { course, users, otherCourseId };
};

before(async () => {
  await sequelize.authenticate();
  await sequelize.query("PRAGMA foreign_keys = ON;");
  await sequelize.sync({ force: true });
});

beforeEach(async () => {
  await AdminNotification.destroy({ where: {} });
  await User.destroy({ where: {} });
  await Course.destroy({ where: {} });
});

afterEach(() => {
  mock.restoreAll();
});

after(async () => {
  await sequelize.close();
});
test("deleteCourseHard passes the transaction to course.destroy", async () => {
  const { course } = await seedCourseWithUsers(0);
  const originalDestroy = Course.prototype.destroy;
  let receivedTransaction = null;

  mock.method(Course.prototype, "destroy", async function (options) {
    receivedTransaction = options?.transaction;
    return originalDestroy.call(this, options);
  });

  const { state, res } = createResponse();

  await deleteCourseHard(makeReq(course.id), res);

  assert.equal(state.statusCode, 200);
  assert.ok(receivedTransaction, "course.destroy must receive a transaction");
  assert.equal(receivedTransaction.finished, "commit");
});

test("deleteCourseHard deletes course, cleans up all enrolled users, and creates admin notification", async () => {
  const { course, users, otherCourseId } = await seedCourseWithUsers(2);
  const { state, res } = createResponse();

  await deleteCourseHard(makeReq(course.id, { force: "true" }), res);

  assert.equal(state.statusCode, 200);
  assert.deepEqual(state.body, {
    success: true,
    message: `Course "${course.title}" has been permanently deleted.`,
    cleanedUpUsers: 2,
  });

  assert.equal(await Course.findByPk(course.id), null);

  for (const user of users) {
    const freshUser = await User.findByPk(user.id);
    assert.deepEqual(freshUser.purchasedCourses, [{ courseId: otherCourseId }]);
  }

  const notifications = await AdminNotification.findAll();
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0].title, "Course Permanently Deleted");
});

test("deleteCourseHard returns 409 when enrolled users exist without force=true and makes zero DB changes", async () => {
  const { course, users, otherCourseId } = await seedCourseWithUsers(2);
  const { state, res } = createResponse();

  await deleteCourseHard(makeReq(course.id), res);

  assert.equal(state.statusCode, 409);
  assert.equal(state.body.success, false);
  assert.equal(state.body.enrolledCount, 2);
  assert.equal(state.body.enrolledUsers.length, 2);

  assert.ok(await Course.findByPk(course.id));
  for (const user of users) {
    const freshUser = await User.findByPk(user.id);
    assert.deepEqual(freshUser.purchasedCourses, [
      { courseId: course.id },
      { courseId: otherCourseId },
    ]);
  }
  assert.equal(await AdminNotification.count(), 0);
});

test("deleteCourseHard makes no user or notification changes when course destroy fails", async () => {
  const { course, users, otherCourseId } = await seedCourseWithUsers(2);

  mock.method(Course.prototype, "destroy", async () => {
    throw new Error("simulated course destroy failure");
  });

  const { state, res } = createResponse();
  await deleteCourseHard(makeReq(course.id, { force: "true" }), res);

  assert.equal(state.statusCode, 500);
  assert.equal(state.body.success, false);

  assert.ok(await Course.findByPk(course.id));
  for (const user of users) {
    const freshUser = await User.findByPk(user.id);
    assert.deepEqual(freshUser.purchasedCourses, [
      { courseId: course.id },
      { courseId: otherCourseId },
    ]);
  }
  assert.equal(await AdminNotification.count(), 0);
});

test("deleteCourseHard rolls back course destroy when first enrolled user save fails", async () => {
  const { course, users, otherCourseId } = await seedCourseWithUsers(2);

  mock.method(User.prototype, "save", async () => {
    throw new Error("simulated first user save failure");
  });

  const { state, res } = createResponse();
  await deleteCourseHard(makeReq(course.id, { force: "true" }), res);

  assert.equal(state.statusCode, 500);
  assert.equal(state.body.success, false);

  assert.ok(await Course.findByPk(course.id));
  for (const user of users) {
    const freshUser = await User.findByPk(user.id);
    assert.deepEqual(freshUser.purchasedCourses, [
      { courseId: course.id },
      { courseId: otherCourseId },
    ]);
  }
  assert.equal(await AdminNotification.count(), 0);
});

test("deleteCourseHard rolls back course destroy and first user save when second user save fails", async () => {
  const { course, users, otherCourseId } = await seedCourseWithUsers(2);
  const originalSave = User.prototype.save;
  let saveCalls = 0;

  mock.method(User.prototype, "save", async function (options) {
    saveCalls += 1;
    if (saveCalls === 2) {
      throw new Error("simulated second user save failure");
    }
    return originalSave.call(this, options);
  });

  const { state, res } = createResponse();
  await deleteCourseHard(makeReq(course.id, { force: "true" }), res);

  assert.equal(saveCalls, 2);
  assert.equal(state.statusCode, 500);
  assert.equal(state.body.success, false);

  assert.ok(await Course.findByPk(course.id));
  for (const user of users) {
    const freshUser = await User.findByPk(user.id);
    assert.deepEqual(freshUser.purchasedCourses, [
      { courseId: course.id },
      { courseId: otherCourseId },
    ]);
  }
  assert.equal(await AdminNotification.count(), 0);
});

test("deleteCourseHard rolls back course destroy and user updates when AdminNotification create fails", async () => {
  const { course, users, otherCourseId } = await seedCourseWithUsers(2);

  mock.method(AdminNotification, "create", async () => {
    throw new Error("simulated notification creation failure");
  });

  const { state, res } = createResponse();
  await deleteCourseHard(makeReq(course.id, { force: "true" }), res);

  assert.equal(state.statusCode, 500);
  assert.equal(state.body.success, false);

  assert.ok(await Course.findByPk(course.id));
  for (const user of users) {
    const freshUser = await User.findByPk(user.id);
    assert.deepEqual(freshUser.purchasedCourses, [
      { courseId: course.id },
      { courseId: otherCourseId },
    ]);
  }
  assert.equal(await AdminNotification.count(), 0);
});

test("deleteCourseHard succeeds when there are no enrolled users", async () => {
  const { course } = await seedCourseWithUsers(0);
  const { state, res } = createResponse();

  await deleteCourseHard(makeReq(course.id), res);

  assert.equal(state.statusCode, 200);
  assert.deepEqual(state.body, {
    success: true,
    message: `Course "${course.title}" has been permanently deleted.`,
    cleanedUpUsers: 0,
  });

  assert.equal(await Course.findByPk(course.id), null);
  assert.equal(await AdminNotification.count(), 1);
});

test("deleteCourseHard returns 404 for a nonexistent course", async () => {
  const { state, res } = createResponse();

  await deleteCourseHard(makeReq(999999, { force: "true" }), res);

  assert.equal(state.statusCode, 404);
  assert.deepEqual(state.body, {
    success: false,
    message: "Course not found",
  });
  assert.equal(await AdminNotification.count(), 0);
});
