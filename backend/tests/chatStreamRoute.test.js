import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import jwt from "jsonwebtoken";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret";
process.env.AI_SERVICE_URL = "http://127.0.0.1:8000";
process.env.AI_SERVICE_KEY = "test-service-key";

const { default: User } = await import("../models/User.js");
const { default: Preference } = await import("../models/Preference.js");
const { default: app } = await import("../server.js");

let server, baseUrl;
const token = jwt.sign({ id: 1 }, process.env.JWT_SECRET);
const sseBody = (events) => events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("");

before(async () => {
  User.findByPk = async () => ({
    id: 1,
    name: "Harshitha",
    email: "h@example.com",
    role: "student",
    isBlocked: false,
  });
  Preference.findOne = async () => null;
  server = http.createServer(app);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});
after(() => server?.close());
test("POST /api/assistant/chat/stream relays SSE chunks and sanitized route", async (t) => {
  const origFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = origFetch;
  });
  globalThis.fetch = async (url, init) => {
    if (!String(url).startsWith("http://127.0.0.1:8000")) return origFetch(url, init);
    return new Response(
      sseBody([
        { type: "chunk", text: "Hello " },
        { type: "chunk", text: "learner!" },
        { type: "done", reply: "Hello learner!", route: "/courses" },
      ]),
      { status: 200, headers: { "Content-Type": "text/event-stream" } },
    );
  };
  const res = await origFetch(`${baseUrl}/api/assistant/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ message: "Show courses" }),
  });
  assert.equal(res.status, 200);
  const events = (await res.text())
    .split("\n\n")
    .filter((l) => l.startsWith("data: "))
    .map((l) => JSON.parse(l.slice(6)));
  assert.deepEqual(events, [
    { type: "chunk", text: "Hello " },
    { type: "chunk", text: "learner!" },
    { type: "done", reply: "Hello learner!", route: "/courses" },
  ]);
});

test("POST /api/assistant/chat/stream falls back to /assistant/chat on upstream 404", async (t) => {
  const origFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = origFetch;
  });
  globalThis.fetch = async (url, init) => {
    if (!String(url).startsWith("http://127.0.0.1:8000")) return origFetch(url, init);
    if (String(url).endsWith("/stream")) return new Response("Not Found", { status: 404 });
    return new Response(JSON.stringify({ reply: "Fallback reply", route: null }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  const res = await origFetch(`${baseUrl}/api/assistant/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ message: "Hi" }),
  });
  const events = (await res.text())
    .split("\n\n")
    .filter((l) => l.startsWith("data: "))
    .map((l) => JSON.parse(l.slice(6)));
  assert.deepEqual(events, [
    { type: "chunk", text: "Fallback reply" },
    { type: "done", reply: "Fallback reply", route: null },
  ]);
});
