import { LessonContent } from "../models/index.js";
import { getAIServiceHeaders } from "../utils/aiService.js";

const DEFAULT_TIMEOUT_MS = 30000;
const MAX_INTRODUCTION_LENGTH = 5000;
const MAX_CONCEPTS = 20;
const MAX_CONCEPT_LENGTH = 300;

export class SummaryServiceError extends Error {
  constructor(code, status, retryable = false) {
    super("Summary generation is temporarily unavailable");
    this.name = "SummaryServiceError";
    this.code = code;
    this.status = status;
    this.retryable = retryable;
  }
}

const invalidResponse = () => new SummaryServiceError("INVALID_PROVIDER_RESPONSE", 502);

const normalizeText = (value, maxLength) => {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  if (!normalized || normalized.length > maxLength) return null;
  return normalized;
};

export const validateSummaryResponse = (payload) => {
  if (!payload || typeof payload !== "object") throw invalidResponse();

  const introduction = normalizeText(payload.introduction, MAX_INTRODUCTION_LENGTH);
  if (!introduction || !Array.isArray(payload.key_concepts)) throw invalidResponse();

  if (payload.key_concepts.length < 1 || payload.key_concepts.length > MAX_CONCEPTS) {
    throw invalidResponse();
  }

  const keyConcepts = payload.key_concepts.map((concept) => {
    const normalized = normalizeText(concept, MAX_CONCEPT_LENGTH);
    if (!normalized) throw invalidResponse();
    return normalized;
  });

  return { introduction, keyConcepts };
};

export const requestSummary = async (
  topic,
  {
    fetchImpl = fetch,
    serviceUrl = process.env.AI_SERVICE_URL,
    serviceKey = process.env.AI_SERVICE_KEY,
    timeoutMs = Number(process.env.SUMMARY_SERVICE_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS,
    signal,
  } = {},
) => {
  if (!serviceUrl || !String(serviceUrl).trim()) {
    throw new SummaryServiceError("SERVICE_CONFIGURATION", 500);
  }

  let headers;
  try {
    headers = getAIServiceHeaders(serviceKey);
  } catch {
    throw new SummaryServiceError("SERVICE_CONFIGURATION", 500);
  }

  const controller = new AbortController();
  let abortCategory;
  const abortFor = (category) => {
    if (!controller.signal.aborted) {
      abortCategory = category;
      controller.abort();
    }
  };
  const abortForClient = () => abortFor("CLIENT_DISCONNECT");

  signal?.addEventListener("abort", abortForClient, { once: true });
  if (signal?.aborted) abortForClient();

  const effectiveTimeout =
    Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_TIMEOUT_MS;
  const timeout = setTimeout(() => abortFor("PROVIDER_TIMEOUT"), effectiveTimeout);

  try {
    const response = await fetchImpl(
      `${String(serviceUrl).replace(/\/+$/, "")}/generate-summary`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({ topic }),
        signal: controller.signal,
      },
    );

    if (response.status === 401 || response.status === 403) {
      throw new SummaryServiceError("PROVIDER_AUTHENTICATION", 502);
    }
    if (response.status >= 500 || response.status === 408 || response.status === 429) {
      throw new SummaryServiceError("PROVIDER_UNAVAILABLE", 503, true);
    }
    if (!response.ok) {
      throw new SummaryServiceError("PROVIDER_REQUEST_REJECTED", 502);
    }

    let payload;
    try {
      payload = await response.json();
    } catch {
      throw invalidResponse();
    }
    if (payload?.error) throw invalidResponse();
    return validateSummaryResponse(payload);
  } catch (error) {
    if (error instanceof SummaryServiceError) throw error;
    if (abortCategory === "PROVIDER_TIMEOUT") {
      throw new SummaryServiceError("PROVIDER_TIMEOUT", 503, true);
    }
    if (abortCategory === "CLIENT_DISCONNECT") {
      throw new SummaryServiceError("CLIENT_DISCONNECT", 499);
    }
    throw new SummaryServiceError("PROVIDER_UNAVAILABLE", 503, true);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abortForClient);
  }
};

export const persistSummary = async (
  lessonId,
  { introduction, keyConcepts },
  { LessonContentModel = LessonContent } = {},
) => {
  const existing = await LessonContentModel.findOne({ where: { lessonId } });
  if (existing) {
    await existing.update({ introduction, keyConcepts });
    return existing;
  }
  return LessonContentModel.create({ lessonId, introduction, keyConcepts });
};
