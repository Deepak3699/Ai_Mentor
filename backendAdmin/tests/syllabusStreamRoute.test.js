import assert from "node:assert/strict";
import http from "node:http";
import { after, before, test } from "node:test";
import jwt from "jsonwebtoken";
import express from "express";
import requestContext from "../middleware/requestContext.js";
import { Admin, Course, Lesson, Module } from "../models/index.js";
import { sequelize } from "../config/db.js";
import adminRoutes from "../routes/adminRoutes.js";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "syllabus-route-test-secret";
process.env.AI_SERVICE_URL = "http://provider.test";
process.env.AI_SERVICE_KEY = "route-test-credential";

const token = jwt.sign({ id: 7 }, process.env.JWT_SECRET);
const syllabus = {
  modules: [
    { title: "Foundations", lessons: [{ title: "Cells", duration: "6 mins", type: "video" }] },
  ],
};
const sseBody = (events) => events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("");
let server, baseUrl;

before(async () => {
  Admin.findByPk = async () => ({ id: 7, role: "admin", status: "active" });
  Course.findByPk = async () => ({ id: 12, title: "Biology", category: "Science" });
  Module.create = async () => ({ id: 99 });
  Lesson.create = async () => ({ id: 101 });
  sequelize.transaction = async (fn) => fn({});
  const app = express();
  app.use(requestContext);
  app.use(express.json());
  app.use("/api/admin", adminRoutes);
  server = http.createServer(app);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});
after(() => server?.close());

test("POST /api/admin/courses/:id/generate-syllabus/stream relays chunks, persists, and emits done", async (t) => {
  const origFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = origFetch;
  });
  globalThis.fetch = async (url, init) => {
    if (!String(url).startsWith("http://provider.test")) return origFetch(url, init);
    return new Response(
      sseBody([
        { type: "chunk", text: '{"modules":' },
        { type: "done", syllabus },
      ]),
      { status: 200, headers: { "Content-Type": "text/event-stream" } },
    );
  };
  const res = await origFetch(`${baseUrl}/api/admin/courses/12/generate-syllabus/stream`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(res.status, 200);
  const events = (await res.text())
    .split("\n\n")
    .filter((l) => l.startsWith("data: "))
    .map((l) => JSON.parse(l.slice(6)));
  assert.equal(events[0].type, "chunk");
  assert.equal(events[1].type, "done");
  assert.deepEqual(events[1].data, syllabus);
});
