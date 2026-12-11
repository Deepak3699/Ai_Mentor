# FastAPI Assistant & RAG Retrieval Endpoints

This document describes the currently implemented and registered assistant endpoint in `ai_service/backend/api/v1/`.

> **Note on RAG Retrieval & Citations:** Dedicated RAG retrieval routes and structured citation fields are not yet registered in `ai_service/backend/api/v1/router.py`. Course-specific grounding is currently supplied via the `context` field of `POST /assistant/chat`.

---

## `POST /assistant/chat`

Service-authenticated endpoint for generating AI Mentor responses grounded in the caller-supplied `context` and conversation `history`.

- **Authentication:** Requires a valid service key (`Depends(verify_service_key)`).
- **Handler:** `ai_service/backend/api/v1/endpoints/assistant.py` (`assistant_chat`)
- **Service:** `ai_service/backend/services/assistant_service.py` (`generate_assistant_response`)

### Request Schema (`AssistantRequest`)

| Field | Type | Constraints | Description |
|---|---|---|---|
| `message` | `string` | Required, `1..4000` chars | Current user message. |
| `history` | `AssistantHistoryTurn[]` | Optional, default `[]`, max `20` items | Prior conversation turns. |
| `context` | `string` | Required, max `10000` chars | Caller-supplied user/course context. |

Each `AssistantHistoryTurn` object contains:
- `role`: `"user"` or `"model"` (`^(user|model)$`)
- `text`: `string` (`1..2000` chars)

### Response Schema (`AssistantResponse`)

| Field | Type | Description |
|---|---|---|
| `reply` | `string` | Assistant reply text (non-empty). |
| `route` | `string \| null` | Optional navigation route extracted from `ROUTE:/page-name`. |
| `error` | `string \| null` | Error classification key when a fallback response is returned (`config`, `rate_limited`, `unavailable`, `timeout`, `network`, `generic`). |

### Examples

#### Success Example
```json
// Request
{
  "message": "Where can I find my enrolled courses?",
  "history": [
    { "role": "user", "text": "Hi!" },
    { "role": "model", "text": "Hello! How can I help you today?" }
  ],
  "context": "Enrolled courses: Intro to Python. Experience level: beginner."
}

// Response (200 OK)
{
  "reply": "You can view your enrolled courses on the Courses page.",
  "route": "/courses",
  "error": null
}
```

#### Empty History / No Route Example
```json
// Request
{
  "message": "How should I study Python?",
  "history": [],
  "context": "Experience level: beginner."
}

// Response (200 OK)
{
  "reply": "Start with short daily practice sessions and build small scripts.",
  "route": null,
  "error": null
}
```

#### Fallback / Rate-Limited Error Example
```json
// Response (200 OK with fallback message and error key)
{
  "reply": "I am receiving too many requests right now. Please wait a moment and ask me again!",
  "route": null,
  "error": "rate_limited"
}
```
