import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { Writable } from "node:stream";
import express from "express";
import requestContext, {
  CORRELATION_ID_HEADER,
  runWithRequestContext,
} from "../middleware/requestContext.js";
import buildLogger from "../utils/logger.js";
import { getAIServiceHeaders } from "../utils/aiService.js";
import { askAssistantAI } from "../services/assistantAIService.js";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let server,
  baseUrl,
  logLines = [],
  testLogger;

before(async () => {
  const stream = new Writable({
    write(chunk, _enc, cb) {
      logLines.push(chunk.toString("utf8").trim());
      cb();
    },
  });
  testLogger = buildLogger("TEST_CORRELATION", ["headers.authorization", "password", "token"], {
    destination: stream,
    level: "info",
  });
  const app = express();
  app.use(requestContext);
  app.use(express.json());
  app.post("/ping", (req, res) => {
    testLogger.info(
      { step: "entry", headers: req.headers, password: req.body?.password },
      "Request received",
    );
    const downstreamHeaders = getAIServiceHeaders("test-secret-key");
    testLogger.info({ step: "exit" }, "Request completed");
    res.status(200).json({
      reqId: req.id,
      correlationId: req.correlationId,
      downstreamCorrelationId: downstreamHeaders[CORRELATION_ID_HEADER],
    });
  });
  server = http.createServer(app);
  await new Promise((r) => server.listen(0, r));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((r) => server.close(r));
});

test("generates UUID when none supplied", async () => {
  const res = await fetch(`${baseUrl}/ping`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  const id = res.headers.get("x-correlation-id");
  const body = await res.json();
  assert.match(id, UUID_REGEX);
  assert.match(res.headers.get("x-request-id"), UUID_REGEX);
  assert.equal(body.downstreamCorrelationId, id);
});

test("accepts valid incoming X-Correlation-ID across logs and downstream headers while keeping X-Request-Id server-generated", async () => {
  logLines = [];
  const incomingId = "trace-client_01.req-944";
  const res = await fetch(`${baseUrl}/ping`, {
    method: "POST",
    headers: { "Content-Type": "application/json", [CORRELATION_ID_HEADER]: incomingId },
    body: "{}",
  });
  assert.equal(res.headers.get("x-correlation-id"), incomingId);
  assert.match(res.headers.get("x-request-id"), UUID_REGEX);
  assert.notEqual(res.headers.get("x-request-id"), incomingId);
  const logs = logLines.map((l) => JSON.parse(l));
  assert.equal(logs[0].correlationId, incomingId);
  assert.equal(logs[1].correlationId, incomingId);
});

test("replaces invalid incoming IDs safely", async () => {
  for (const bad of ["bad spaces", "<script>alert(1)</script>", "a".repeat(129)]) {
    const res = await fetch(`${baseUrl}/ping`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Correlation-ID": bad },
      body: "{}",
    });
    const returned = res.headers.get("x-correlation-id");
    assert.notEqual(returned, bad);
    assert.match(returned, UUID_REGEX);
  }
});

test("propagates in askAssistantAI only when explicit context exists", async () => {
  assert.equal(getAIServiceHeaders("test-secret-key")[CORRELATION_ID_HEADER], undefined);
  const origFetch = globalThis.fetch,
    origUrl = process.env.AI_SERVICE_URL,
    origKey = process.env.AI_SERVICE_KEY;
  let captured;
  process.env.AI_SERVICE_URL = "http://ai-service.local";
  process.env.AI_SERVICE_KEY = "test-service-key";
  globalThis.fetch = async (_u, opts) => {
    captured = opts.headers;
    return { ok: true, json: async () => ({ reply: "ok" }) };
  };
  try {
    await runWithRequestContext({ correlationId: "job-77", requestId: "job-77" }, async () => {
      await askAssistantAI({ context: {}, message: "hi" });
    });
    assert.equal(captured[CORRELATION_ID_HEADER], "job-77");
  } finally {
    globalThis.fetch = origFetch;
    process.env.AI_SERVICE_URL = origUrl;
    process.env.AI_SERVICE_KEY = origKey;
  }
});
