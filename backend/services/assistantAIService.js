import buildLogger from "../utils/logger.js";
const logger = buildLogger("ASSISTANT_AI");
const TIMEOUT_MS = 20000;
const MESSAGES = {
  config: "The AI Assistant is currently offline. Please try again later.",
  rate_limited:
    "I am receiving too many requests right now. Please wait a moment and ask me again!",
  unavailable: "The AI service is temporarily unavailable. Please try again shortly.",
  timeout: "The AI service took too long to respond. Please try again shortly.",
  network: "The AI service is temporarily unavailable. Please try again shortly.",
  generic: "The AI Assistant is currently unavailable. Please try again later.",
  malformed_response: "The AI Assistant couldn't generate a response. Please try again.",
};
const categorizeStatus = (s) =>
  s === 429
    ? "rate_limited"
    : [408, 504].includes(s)
      ? "timeout"
      : s >= 500
        ? "unavailable"
        : "generic";
export const askAssistantAI = async ({ context, message, history = [], requestId }) => {
  const url = process.env.AI_SERVICE_URL;
  const key = process.env.AI_SERVICE_KEY;
  if (!url || !key) return { ok: false, category: "config", message: MESSAGES.config };
  try {
    const response = await fetch(`${url.replace(/\/+$/, "")}/assistant/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-service-key": key },
      body: JSON.stringify({ message, history, context }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      const category = categorizeStatus(response.status);
      logger.warn({ requestId, category, status: response.status }, "Assistant AI request failed");
      return { ok: false, category, message: MESSAGES[category] };
    }
    let data;
    try {
      data = await response.json();
    } catch {
      return { ok: false, category: "malformed_response", message: MESSAGES.malformed_response };
    }
    if (!data || typeof data.reply !== "string" || !data.reply.trim())
      return { ok: false, category: "malformed_response", message: MESSAGES.malformed_response };
    if (data.error) return { ok: false, category: data.error };
    return { ok: true, text: data.reply, route: data.route };
  } catch (error) {
    const category =
      error.name === "TimeoutError" || error.name === "AbortError" ? "timeout" : "network";
    logger.warn({ requestId, category }, "Assistant AI request failed");
    return { ok: false, category, message: MESSAGES[category] };
  }
};
export async function* streamAssistantAI({ context, message, history = [], requestId, signal }) {
  const url = process.env.AI_SERVICE_URL;
  const key = process.env.AI_SERVICE_KEY;
  if (!url || !key) {
    yield { type: "error", category: "config", message: MESSAGES.config };
    return;
  }
  const combinedSignal = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)])
    : AbortSignal.timeout(TIMEOUT_MS);
  try {
    const response = await fetch(`${url.replace(/\/+$/, "")}/assistant/chat/stream`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        "x-service-key": key,
      },
      body: JSON.stringify({ message, history, context }),
      signal: combinedSignal,
    });
    if (response.status === 404 || response.status === 405) {
      const fallback = await askAssistantAI({ context, message, history, requestId });
      if (!fallback.ok) {
        yield {
          type: "error",
          category: fallback.category,
          message: fallback.message || MESSAGES.generic,
        };
        return;
      }
      yield { type: "chunk", text: fallback.text };
      yield { type: "done", reply: fallback.text, route: fallback.route || null };
      return;
    }
    if (!response.ok || !response.body) {
      const category = categorizeStatus(response.status);
      logger.warn({ requestId, category, status: response.status }, "Assistant AI stream failed");
      yield { type: "error", category, message: MESSAGES[category] };
      return;
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "",
      accumulated = "",
      completed = false;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith("data:")) continue;
        const jsonPart = line.slice(5).trim();
        if (!jsonPart) continue;
        let event;
        try {
          event = JSON.parse(jsonPart);
        } catch {
          continue;
        }
        if (event.type === "chunk" && typeof event.text === "string" && event.text) {
          accumulated += event.text;
          yield { type: "chunk", text: event.text };
        } else if (event.type === "done") {
          completed = true;
          yield {
            type: "done",
            reply: typeof event.reply === "string" ? event.reply : accumulated,
            route: event.route || null,
          };
          return;
        } else if (event.type === "error") {
          completed = true;
          const category = event.error || "generic";
          yield {
            type: "error",
            category,
            message: event.message || MESSAGES[category] || MESSAGES.generic,
          };
          return;
        }
      }
    }
    if (!completed) {
      if (accumulated.trim()) yield { type: "done", reply: accumulated.trim(), route: null };
      else
        yield {
          type: "error",
          category: "malformed_response",
          message: MESSAGES.malformed_response,
        };
    }
  } catch (error) {
    if (signal?.aborted) return;
    const category =
      error.name === "TimeoutError" || error.name === "AbortError" ? "timeout" : "network";
    logger.warn({ requestId, category }, "Assistant AI stream failed");
    yield { type: "error", category, message: MESSAGES[category] };
  }
}
