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
const { default: Notification } = await import("../models/Notification.js");
const { default: cloudinary } = await import("../config/cloudinary.js");
const { deleteAccount } = await import("../controllers/userController.js");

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

let userCounter = 0;

const seedUserGraph = async () => {
  userCounter += 1;
  const user = await User.create({
    name: `Delete User ${userCounter}`,
    email: `delete-user-${userCounter}-${Date.now()}@example.com`,
    password: "hashed-password",
  });

  const post = await CommunityPost.create({
    userId: user.id,
    type: "global",
    content: "Post to delete with account",
  });

  const notification = await Notification.create({
    userId: user.id,
    title: "Welcome",
    message: "Account notification",
    type: "system",
  });

  return { user, post, notification };
};

before(async () => {
  await sequelize.authenticate();
  await sequelize.query("PRAGMA foreign_keys = ON;");
  await sequelize.sync({ force: true });
});

beforeEach(async () => {
  await Notification.destroy({ where: {} });
  await CommunityPost.destroy({ where: {} });
  await User.destroy({ where: {} });
});

afterEach(() => {
  mock.restoreAll();
});

after(async () => {
  await sequelize.close();
});

test("deleteAccount removes posts, notifications, and user and calls Cloudinary after commit", async () => {
  const { user, post, notification } = await seedUserGraph();
  const destroyMock = mock.method(cloudinary.uploader, "destroy", async () => ({
    result: "ok",
  }));

  const { state, res } = createResponse();
  await deleteAccount({ user: { id: user.id } }, res);

  assert.equal(state.statusCode, 200);
  assert.deepEqual(state.body, { message: "Account Deleted Successfully" });

  assert.equal(await CommunityPost.findByPk(post.id), null);
  assert.equal(await Notification.findByPk(notification.id), null);
  assert.equal(await User.findByPk(user.id), null);

  assert.equal(destroyMock.mock.callCount(), 1);
  assert.deepEqual(destroyMock.mock.calls[0].arguments, [`user_avatars/user_${user.id}`]);
});

test("deleteAccount rolls back post deletion and skips Cloudinary when notification delete fails", async () => {
  const { user, post, notification } = await seedUserGraph();
  const destroyMock = mock.method(cloudinary.uploader, "destroy", async () => ({
    result: "ok",
  }));

  mock.method(Notification, "destroy", async () => {
    throw new Error("simulated notification destroy failure");
  });

  const { state, res } = createResponse();
  await deleteAccount({ user: { id: user.id } }, res);

  assert.equal(state.statusCode, 500);
  assert.equal(state.body.success, false);
  assert.equal(state.body.error.code, "INTERNAL_SERVER_ERROR");

  assert.ok(await CommunityPost.findByPk(post.id));
  assert.ok(await Notification.findByPk(notification.id));
  assert.ok(await User.findByPk(user.id));
  assert.equal(destroyMock.mock.callCount(), 0);
});

test("deleteAccount rolls back post and notification deletes and skips Cloudinary when user delete fails", async () => {
  const { user, post, notification } = await seedUserGraph();
  const destroyMock = mock.method(cloudinary.uploader, "destroy", async () => ({
    result: "ok",
  }));

  mock.method(User, "destroy", async () => {
    throw new Error("simulated user destroy failure");
  });

  const { state, res } = createResponse();
  await deleteAccount({ user: { id: user.id } }, res);

  assert.equal(state.statusCode, 500);
  assert.equal(state.body.success, false);
  assert.equal(state.body.error.code, "INTERNAL_SERVER_ERROR");

  assert.ok(await CommunityPost.findByPk(post.id));
  assert.ok(await Notification.findByPk(notification.id));
  assert.ok(await User.findByPk(user.id));
  assert.equal(destroyMock.mock.callCount(), 0);
});

test("deleteAccount keeps DB deletion committed when Cloudinary cleanup fails after commit", async () => {
  const { user, post, notification } = await seedUserGraph();
  const destroyMock = mock.method(cloudinary.uploader, "destroy", async () => {
    throw new Error("simulated cloudinary outage");
  });

  const { state, res } = createResponse();
  await deleteAccount({ user: { id: user.id } }, res);

  assert.equal(state.statusCode, 200);
  assert.deepEqual(state.body, { message: "Account Deleted Successfully" });
  assert.equal(destroyMock.mock.callCount(), 1);

  assert.equal(await CommunityPost.findByPk(post.id), null);
  assert.equal(await Notification.findByPk(notification.id), null);
  assert.equal(await User.findByPk(user.id), null);
});
