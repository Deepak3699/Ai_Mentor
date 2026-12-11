import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

export const CORRELATION_ID_HEADER = "X-Correlation-ID";
export const REQUEST_ID_HEADER = "X-Request-Id";

const CORRELATION_ID_PATTERN = /^[A-Za-z0-9._-]{1,128}$/;

const requestContextStorage = new AsyncLocalStorage();

export function isValidCorrelationId(value) {
  if (typeof value !== "string") {
    return false;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed === value && CORRELATION_ID_PATTERN.test(trimmed);
}

export function resolveCorrelationId(candidate) {
  if (typeof candidate === "string") {
    const trimmed = candidate.trim();
    if (CORRELATION_ID_PATTERN.test(trimmed)) {
      return trimmed;
    }
  }

  return randomUUID();
}

export function getRequestContext() {
  return requestContextStorage.getStore() || null;
}

export function getCorrelationId() {
  return requestContextStorage.getStore()?.correlationId ?? null;
}

export function runWithRequestContext(context, fn) {
  return requestContextStorage.run(context, fn);
}

export default function requestContext(req, res, next) {
  // Keep req.id / X-Request-Id strictly server-generated (enforced by errorLeaks.test.js)
  const requestId = randomUUID();

  // Accept valid incoming X-Correlation-ID under documented policy, otherwise generate UUID
  const incomingCorrelationHeader =
    req.get?.(CORRELATION_ID_HEADER) ?? req.headers?.["x-correlation-id"];
  const incomingValue = Array.isArray(incomingCorrelationHeader)
    ? incomingCorrelationHeader[0]
    : incomingCorrelationHeader;
  const correlationId = resolveCorrelationId(incomingValue);

  req.id = requestId;
  req.correlationId = correlationId;

  res.setHeader(REQUEST_ID_HEADER, requestId);
  res.setHeader(CORRELATION_ID_HEADER, correlationId);

  requestContextStorage.run({ correlationId, requestId }, () => {
    next();
  });
}
