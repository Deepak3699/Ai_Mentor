import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import http from "node:http";

process.env.NODE_ENV = "test";
process.env.AUTH_LOGIN_RATE_LIMIT_MAX = "2";
process.env.AUTH_LOGIN_RATE_LIMIT_WINDOW_MS = "1000";

const { loginLimiter } = await import("../middleware/rateLimiter.js");

test("login limiter blocks excess requests and resets after its window", async () => {
  const app = express();

  app.post("/login", loginLimiter, (req, res) => {
    res.status(200).json({ success: true });
  });

  const server = http.createServer(app);

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    // First two requests should pass.
    const first = await fetch(`${baseUrl}/login`, { method: "POST" });
    const second = await fetch(`${baseUrl}/login`, { method: "POST" });

    assert.equal(first.status, 200);
    assert.equal(second.status, 200);

    // Third request should be rate limited.
    const blocked = await fetch(`${baseUrl}/login`, { method: "POST" });

    assert.equal(blocked.status, 429);
    assert.ok(blocked.headers.get("retry-after"));
    assert.match(blocked.headers.get("content-type"), /application\/json/);

    const data = await blocked.json();
    assert.equal(data.success, false);
    assert.match(data.message, /Too many login attempts/i);

    // Wait for the rate-limit window to reset.
    await new Promise((resolve) => setTimeout(resolve, 1100));

    const afterReset = await fetch(`${baseUrl}/login`, { method: "POST" });

    assert.equal(afterReset.status, 200);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
