import {
  CORRELATION_ID_HEADER,
  REQUEST_ID_HEADER,
  getCorrelationId,
  resolveCorrelationId,
} from "../middleware/requestContext.js";

export function getAIServiceHeaders(
  serviceKey = process.env.AI_SERVICE_KEY,
  explicitCorrelationId = null,
) {
  if (typeof serviceKey !== "string" || !serviceKey.trim()) {
    throw new Error("AI service credential is not configured");
  }

  const headers = { "x-service-key": serviceKey.trim() };
  const correlationId = explicitCorrelationId
    ? resolveCorrelationId(explicitCorrelationId)
    : getCorrelationId();

  if (correlationId) {
    headers[CORRELATION_ID_HEADER] = correlationId;
    headers[REQUEST_ID_HEADER] = correlationId;
  }

  return headers;
}
