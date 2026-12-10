# FastAPI Authentication and Common Headers Documentation

## 1. Overview

The AI Mentor AI service runs on FastAPI (Python) and handles AI tasks like lesson generation, quizzes, flashcards, code explanation, and the AI assistant chat. To make sure only our own Node.js backend can call protected AI routes, the service uses a shared secret key passed inside an HTTP request header.

## 2. How Authentication Works

- **Header Name:** `x-service-key` (HTTP headers are not case-sensitive, so `x-service-key` and `X-Service-Key` both work).
- **Environment Variable:** `AI_SERVICE_KEY` (stored inside `ai_service/backend/.env`).
- **Example Placeholder in `.env.example`:** `AI_SERVICE_KEY=your_internal_ai_service_key`
- **Where the check happens:** The check is written in the `verify_service_key` function inside `ai_service/backend/utils/service_auth.py`.
- **How it checks the key:** When a request arrives at a protected route, FastAPI reads the `x-service-key` header and compares it with `AI_SERVICE_KEY` using `hmac.compare_digest()` (a safe comparison method that prevents timing attacks).
- **What happens if `AI_SERVICE_KEY` is not set:** The AI service will still start normally because `validate_config()` in `ai_service/backend/config.py` does not check `AI_SERVICE_KEY` at startup. However, any call to a protected endpoint will fail with a `503` error until the key is configured.

## 3. Protected vs. Public Endpoints

### Protected Endpoint (requires `x-service-key` header)

- `POST /assistant/chat` — Calls the AI assistant. This is currently the only route that enforces `verify_service_key`.

### Public Endpoints (do NOT require `x-service-key`)

- `GET /` — Health and readiness check.
- `POST /generate` — Starts lesson script, audio, video, and subtitle generation.
- `POST /generate-quiz` — Generates a quiz from lesson text.
- `POST /explain-code` — Explains, debugs, or optimizes code.
- `POST /generate-syllabus` — Generates a course syllabus.
- `POST /generate-flashcards` — Generates study flashcards.
- `GET /status/{job_id}` — Checks the status of a lesson generation job.
- `GET /transcript/{filename}` — Returns a generated transcript.
- `GET /voices` — Lists available narration voices.
- `GET /video-stream/{filename}` — Serves generated local video files.
- `GET /transcript-stream/{filename}` — Serves generated local transcript files.
- `GET /docs`, `GET /redoc`, `GET /openapi.json` — FastAPI interactive API documentation.

## 4. Health and Readiness Check Access

There is no separate `/health` or `/ready` URL in this service. Instead, `GET /` is used as the public health and readiness check. Anyone (including local dev runners and deployment health checks) can call `GET /` without any authentication key.

When the service is running properly, it replies with HTTP `200` and:

```json
{ "message": "AI Lesson Generator Backend Running" }
```

## 5. Common Request Headers

| Header          | Requirement                                              | Example Value                    | Purpose                                                  |
| :-------------- | :------------------------------------------------------- | :------------------------------- | :------------------------------------------------------- |
| `x-service-key` | Required on protected endpoints (`POST /assistant/chat`) | `<your_internal_ai_service_key>` | Authenticates internal requests from the Node.js backend |
| `Content-Type`  | Required on `POST` endpoints sending JSON                | `application/json`               | Tells the server the request body is JSON                |
| `Accept`        | Optional                                                 | `application/json`               | Tells the server the client expects a JSON response      |

> **Note on CORS:** In `ai_service/backend/main.py`, `CORSMiddleware` allows all headers (`allow_headers=["*"]`), so custom headers like `x-service-key` are not blocked.

### Example call to a protected endpoint (placeholder key only)

```bash
curl -X POST "http://127.0.0.1:8000/assistant/chat" \
  -H "Content-Type: application/json" \
  -H "x-service-key: <your_internal_ai_service_key>" \
  -d '{"message": "Explain recursion in Python"}'
```

### Example call to the health/readiness endpoint (no key needed)

```bash
curl "http://127.0.0.1:8000/"
```

## 6. Error Responses (Missing, Wrong, or Unconfigured Key)

| Scenario                                                        | HTTP Status               | Response Body                                                |
| :-------------------------------------------------------------- | :------------------------ | :----------------------------------------------------------- |
| Missing `x-service-key` header                                  | `401 Unauthorized`        | `{"detail": "Invalid service authentication."}`              |
| Wrong or mismatched `x-service-key` header                      | `401 Unauthorized`        | `{"detail": "Invalid service authentication."}`              |
| `AI_SERVICE_KEY` not set on the server (`.env` missing the key) | `503 Service Unavailable` | `{"detail": "AI service authentication is not configured."}` |

## 7. Security Reminder

Always use placeholders like `<your_internal_ai_service_key>` in documentation. Never commit real API keys, real `AI_SERVICE_KEY` values, or `.env` files into documentation or GitHub commits.
