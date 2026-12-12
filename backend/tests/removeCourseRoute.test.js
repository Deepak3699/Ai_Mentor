import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { errorHandler, notFoundMiddleware } from "../middleware/errorMiddleware.js";

process.env.JWT_SECRET = "test-jwt-secret";
process.env.NODE_ENV = "test";

const { default: express } = await import("express");
const { default: jwt } = await import("jsonwebtoken");
const { default: User } = await import("../models/User.js");
const { default: userRoutes } = await import("../routes/userRoutes.js");

const ACTOR_ID = "11111111-1111-1111-1111-111111111111";
const OTHER_USER_ID = "22222222-2222-2222-2222-222222222222";

const originals = {
  userFindByPk: User.findByPk,
};

let server;
let baseUrl;
let actor; // the account that is logged in
let otherUser; // an unrelated account that must never be touched

const makeAccount = (id, role) => ({
  id,
  role,
  purchasedCourses: [
    { courseId: 1, courseTitle: "Course One" },
    { courseId: 2, courseTitle: "Course Two" },
  ],
  saves: 0,
  async save() {
    this.saves += 1;
  },
  changed() {},
});

before(async () => {
  User.findByPk = async (id) => {
    if (actor && String(id) === String(actor.id)) return actor;
    if (otherUser && String(id) === String(otherUser.id)) return otherUser;
    return null;
  };

  const app = express();
  app.use(express.json());
  app.use("/api/users", userRoutes);
  app.use(notFoundMiddleware);
  app.use(errorHandler);

  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  User.findByPk = originals.userFindByPk;
  await new Promise((resolve) => server.close(resolve));
  await new Promise((resolve) => setImmediate(resolve));
});

const tokenFor = (id = ACTOR_ID) =>
  jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: "30d",
  });

const postRemove = (body, token) =>
  fetch(`${baseUrl}/api/users/remove-course`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });

const courseIds = (account) => account.purchasedCourses.map((c) => c.courseId);

beforeEach(() => {
  actor = makeAccount(ACTOR_ID, "user");
  otherUser = makeAccount(OTHER_USER_ID, "user");
});

test("a request without a token is rejected with 401", async () => {
  const res = await postRemove({ courseId: 1 });

  assert.equal(res.status, 401);
  assert.equal(actor.saves, 0);
});

test("an ordinary logged-in learner cannot remove a purchased course", async () => {
  const res = await postRemove({ courseId: 1 }, tokenFor());

  assert.equal(res.status, 403);
  const body = await res.json();
  assert.equal(body.error.code, "FORBIDDEN");
  assert.match(body.error.message, /admin access required/i);
  assert.deepEqual(courseIds(actor), [1, 2]);
  assert.equal(actor.saves, 0);
});

test("the role check runs before body validation, so a learner always gets 403", async () => {
  for (const body of [{}, { courseId: "" }, { courseId: 1 }]) {
    const res = await postRemove(body, tokenFor());
    assert.equal(res.status, 403);
  }
  assert.equal(actor.saves, 0);
});

test("an admin with an invalid course id receives 400 and nothing changes", async () => {
  actor.role = "admin";

  for (const body of [{}, { courseId: "" }]) {
    const res = await postRemove(body, tokenFor());
    assert.equal(res.status, 400);
    const payload = await res.json();
    assert.equal(payload.error.message, "Validation failed");
  }

  assert.deepEqual(courseIds(actor), [1, 2]);
  assert.equal(actor.saves, 0);
});

test("an admin can still remove a purchased course from their own account", async () => {
  actor.role = "admin";

  const res = await postRemove({ courseId: 1 }, tokenFor());

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.message, "Course removed successfully");
  assert.deepEqual(courseIds(actor), [2]);
  assert.equal(actor.saves, 1);
});

test("the route only ever changes the logged-in account, never one named in the body", async () => {
  actor.role = "admin";

  await postRemove({ courseId: 1, userId: OTHER_USER_ID }, tokenFor());

  assert.deepEqual(courseIds(otherUser), [1, 2]);
  assert.equal(otherUser.saves, 0);
});

test("a superadmin is refused by the existing admin-only middleware", async () => {
  actor.role = "superadmin";

  const res = await postRemove({ courseId: 1 }, tokenFor());

  assert.equal(res.status, 403);
  assert.deepEqual(courseIds(actor), [1, 2]);
});
