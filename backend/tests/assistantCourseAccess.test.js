import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import jwt from "jsonwebtoken";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-assistant-course-access";
process.env.AI_SERVICE_URL = "http://ai-service.test";
process.env.AI_SERVICE_KEY = "test-service-key";

const { default: User } = await import("../models/User.js");
const { default: Course } = await import("../models/Course.js");
const { default: Preference } = await import("../models/Preference.js");
const { default: AIVideo } = await import("../models/AIVideo.js");
const { default: app } = await import("../server.js");
const { aiChatLimiter } = await import("../middleware/rateLimiter.js");

const USERS = {
  1: {
    id: 1,
    name: "Purchaser User",
    role: "user",
    status: "active",
    purchasedCourses: [{ courseId: 10 }],
    settings: {},
  },
  2: {
    id: 2,
    name: "Non-Purchaser User",
    role: "user",
    status: "active",
    purchasedCourses: [{ courseId: 99 }],
    settings: {},
  },
  3: {
    id: 3,
    name: "Admin User",
    role: "admin",
    status: "active",
    purchasedCourses: [],
    settings: {},
  },
  4: {
    id: 4,
    name: "Superadmin User",
    role: "superadmin",
    status: "active",
    purchasedCourses: [],
    settings: {},
  },
  5: {
    id: 5,
    name: "Blocked User",
    role: "user",
    status: "on-hold",
    purchasedCourses: [{ courseId: 10 }],
    settings: {},
  },
};

const COURSES = {
  10: { id: 10, title: "Paid Course", priceValue: 499, status: "published" },
  20: { id: 20, title: "Free Course", priceValue: 0, status: "published" },
  30: { id: 30, title: "Disabled Course", priceValue: 499, status: "disabled" },
  40: { id: 40, title: "Deleted Course", priceValue: 499, status: "deleted" },
};

const VIDEOS = [
  {
    id: "video-paid-10",
    courseId: 10,
    lessonId: 1,
    jobId: "job-paid-10",
    status: "completed",
    videoUrl: "https://res.cloudinary.com/test/paid10.mp4",
    transcriptName: "transcript-paid-10.json",
    transcript: "Paid course transcript",
  },
];

const originals = {
  userFindByPk: User.findByPk,
  courseFindByPk: Course.findByPk,
  preferenceFindOne: Preference.findOne,
  aiVideoFindOne: AIVideo.findOne,
};

const realFetch = globalThis.fetch;
let server;
let baseUrl;
let forwardedPayloads = [];

before(async () => {
  User.findByPk = async (id) => USERS[id] ?? null;
  Course.findByPk = async (id) => COURSES[Number(id)] ?? null;
  Preference.findOne = async () => null;
  AIVideo.findOne = async ({ where }) => {
    if (where.transcriptName) {
      return VIDEOS.find((v) => v.transcriptName === where.transcriptName) || null;
    }
    return null;
  };

  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith("http://ai-service.test/assistant/chat")) {
      forwardedPayloads.push(JSON.parse(init.body));
      return new Response(
        JSON.stringify({ reply: "Course-verified assistant reply", route: null }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    return realFetch(url, init);
  };

  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  User.findByPk = originals.userFindByPk;
  Course.findByPk = originals.courseFindByPk;
  Preference.findOne = originals.preferenceFindOne;
  AIVideo.findOne = originals.aiVideoFindOne;
  globalThis.fetch = realFetch;
  server.closeAllConnections?.();
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(async () => {
  forwardedPayloads = [];
  for (const id of Object.keys(USERS)) {
    await aiChatLimiter.resetKey(`user:${id}`);
  }
});

const authHeaders = (userId) => ({
  "Content-Type": "application/json",
  ...(userId
    ? { Authorization: `Bearer ${jwt.sign({ id: userId }, process.env.JWT_SECRET)}` }
    : {}),
});

const postChat = async (body, userId = 1) => {
  const res = await realFetch(`${baseUrl}/api/assistant/chat`, {
    method: "POST",
    headers: authHeaders(userId),
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};

const getContext = async (query = "", userId = 1) => {
  const res = await realFetch(`${baseUrl}/api/assistant/context${query}`, {
    method: "GET",
    headers: authHeaders(userId),
  });
  return { status: res.status, body: await res.json() };
};

test("request without courseId behaves identically to before and omits courseId", async () => {
  const { status, body } = await postChat({ message: "Explain React hooks" }, 2);
  assert.equal(status, 200);
  assert.equal(body.reply, "Course-verified assistant reply");
  assert.equal(forwardedPayloads.length, 1);
  assert.equal(forwardedPayloads[0].courseId, undefined);
  assert.equal(forwardedPayloads[0].userId, 2);
});

test("purchaser of paid course can access chat and context with verified courseId and userId forwarded", async () => {
  const chatRes = await postChat({ message: "Summarize module 1", courseId: 10 }, 1);
  assert.equal(chatRes.status, 200);
  assert.equal(chatRes.body.reply, "Course-verified assistant reply");
  assert.equal(forwardedPayloads.length, 1);
  assert.equal(forwardedPayloads[0].courseId, 10);
  assert.equal(forwardedPayloads[0].userId, 1);

  const ctxRes = await getContext("?courseId=10", 1);
  assert.equal(ctxRes.status, 200);
});

test("non-purchaser of paid course is rejected with 403 FORBIDDEN matching aiRoutes.js", async () => {
  const chatRes = await postChat({ message: "Summarize module 1", courseId: 10 }, 2);
  assert.equal(chatRes.status, 403);
  assert.deepEqual(chatRes.body, {
    success: false,
    error: { code: "FORBIDDEN", message: "Course not purchased", details: [] },
  });
  assert.equal(forwardedPayloads.length, 0);

  const ctxRes = await getContext("?courseId=10", 2);
  assert.equal(ctxRes.status, 403);
  assert.deepEqual(ctxRes.body, {
    success: false,
    error: { code: "FORBIDDEN", message: "Course not purchased", details: [] },
  });

  // Parity check with aiRoutes.js transcript endpoint
  const aiRes = await realFetch(`${baseUrl}/api/ai/transcript/transcript-paid-10.json`, {
    headers: authHeaders(2),
  });
  assert.equal(aiRes.status, 403);
  assert.deepEqual(await aiRes.json(), chatRes.body);
});

test("free course (priceValue === 0) is accessible to authenticated non-purchaser", async () => {
  const chatRes = await postChat({ message: "Explain lesson 1", courseId: 20 }, 2);
  assert.equal(chatRes.status, 200);
  assert.equal(forwardedPayloads.length, 1);
  assert.equal(forwardedPayloads[0].courseId, 20);
  assert.equal(forwardedPayloads[0].userId, 2);

  const ctxRes = await getContext("?courseId=20", 2);
  assert.equal(ctxRes.status, 200);
});

test("admin and superadmin can access any published course", async () => {
  const adminRes = await postChat({ message: "Admin check", courseId: 10 }, 3);
  assert.equal(adminRes.status, 200);
  assert.equal(forwardedPayloads[0].courseId, 10);
  assert.equal(forwardedPayloads[0].userId, 3);

  const superadminRes = await postChat({ message: "Superadmin check", courseId: 10 }, 4);
  assert.equal(superadminRes.status, 200);
  assert.equal(forwardedPayloads[1].courseId, 10);
  assert.equal(forwardedPayloads[1].userId, 4);
});

test("blocked user (on-hold) is rejected even if course is in purchasedCourses", async () => {
  const chatRes = await postChat({ message: "Hello", courseId: 10 }, 5);
  assert.equal(chatRes.status, 403);
  assert.equal(forwardedPayloads.length, 0);
});

test("invalid courseId values return 400 VALIDATION_ERROR on both /chat and /context", async () => {
  const invalidValues = ["abc", -1, 0, 1.5, [1, 2], null, true, ""];

  for (const badCourseId of invalidValues) {
    await aiChatLimiter.resetKey("user:1");
    const chatRes = await postChat({ message: "Hello", courseId: badCourseId }, 1);
    assert.equal(chatRes.status, 400, `Expected 400 for courseId=${JSON.stringify(badCourseId)}`);
    assert.equal(chatRes.body.success, false);
    assert.equal(chatRes.body.error.code, "VALIDATION_ERROR");
  }

  for (const badQuery of [
    "?courseId=abc",
    "?courseId=-1",
    "?courseId=0",
    "?courseId=1.5",
    "?courseId=",
  ]) {
    const ctxRes = await getContext(badQuery, 1);
    assert.equal(ctxRes.status, 400, `Expected 400 for query=${badQuery}`);
    assert.equal(ctxRes.body.success, false);
    assert.equal(ctxRes.body.error.code, "VALIDATION_ERROR");
  }
});

test("unknown and unpublished (disabled/deleted) courses return 404 NOT_FOUND without leaking details", async () => {
  const inaccessibleCourseIds = [999999, 30, 40];

  for (const courseId of inaccessibleCourseIds) {
    await aiChatLimiter.resetKey("user:1");
    const chatRes = await postChat({ message: "Inspect course", courseId }, 1);
    assert.equal(chatRes.status, 404, `Expected 404 for courseId=${courseId}`);
    assert.deepEqual(chatRes.body, {
      success: false,
      error: { code: "NOT_FOUND", message: "Course not found", details: [] },
    });

    const ctxRes = await getContext(`?courseId=${courseId}`, 1);
    assert.equal(ctxRes.status, 404, `Expected 404 for context courseId=${courseId}`);
    assert.deepEqual(ctxRes.body, {
      success: false,
      error: { code: "NOT_FOUND", message: "Course not found", details: [] },
    });
  }

  assert.equal(forwardedPayloads.length, 0);
});
