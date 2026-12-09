import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import jwt from "jsonwebtoken";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "chunk-text-test-secret";
process.env.AI_SERVICE_URL = "http://ai-service.test";
process.env.AI_SERVICE_KEY = "test-service-key";

const { default: express } = await import("express");
const { default: User } = await import("../models/User.js");
const { default: aiRoutes } = await import("../routes/aiRoutes.js");

const originalFindByPk = User.findByPk;
const realFetch = globalThis.fetch;
const serviceCalls = [];
const result = {
  chunk_count: 1,
  chunks: [
    {
      index: 0,
      text: "The event loop schedules callbacks.",
      heading_path: {
        course: "JavaScript",
        module: null,
        lesson: "Runtime",
        headings: ["Event Loop"],
      },
      page_range: [2, 3],
      token_estimate: 9,
      content_hash: "a".repeat(64),
      embedding_text: "JavaScript > Runtime > Event Loop\n\nThe event loop schedules callbacks.",
    },
  ],
};

let server;
let baseUrl;

before(async () => {
  User.findByPk = async (id) => (String(id) === "1" ? { id: 1, isBlocked: false } : null);
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith("/chunk-text")) {
      serviceCalls.push({ url: String(url), init });
      return new Response(JSON.stringify(result), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return realFetch(url, init);
  };

  const app = express();
  app.use(express.json());
  app.use("/api/ai", aiRoutes);
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  User.findByPk = originalFindByPk;
  globalThis.fetch = realFetch;
  server.closeAllConnections?.();
  await new Promise((resolve) => server.close(resolve));
});

const post = (body, userId) =>
  realFetch(`${baseUrl}/api/ai/chunk-text`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(userId
        ? { Authorization: `Bearer ${jwt.sign({ id: userId }, process.env.JWT_SECRET)}` }
        : {}),
    },
    body: JSON.stringify(body),
  });

test("chunk preview requires an authenticated user", async () => {
  const response = await post({ text: "# Event Loop\n\nA JavaScript sample." });

  assert.equal(response.status, 401);
  assert.equal(serviceCalls.length, 0);
});

test("chunk preview validates the document before calling the AI service", async () => {
  const response = await post({ text: " " }, 1);

  assert.equal(response.status, 400);
  assert.equal(serviceCalls.length, 0);
});

test("chunk preview proxies sample text and returns structured chunks", async () => {
  const response = await post(
    {
      text: "# Event Loop\n\nThe event loop schedules callbacks.",
      course: "JavaScript",
      lesson: "Runtime",
      page_range: [2, 3],
    },
    1,
  );
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body, result);
  assert.equal(serviceCalls.length, 1);
  assert.equal(serviceCalls[0].init.headers["x-service-key"], "test-service-key");
  assert.deepEqual(JSON.parse(serviceCalls[0].init.body), {
    text: "# Event Loop\n\nThe event loop schedules callbacks.",
    course: "JavaScript",
    lesson: "Runtime",
    page_range: [2, 3],
  });
});
