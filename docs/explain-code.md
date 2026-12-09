# Explain Code API

## Overview

The Explain Code API allows users to explain, debug, or optimize source code using AI providers.

## Endpoint Details

| Property | Value |
|---|---|
| HTTP Method | POST |
| API Endpoint | `/explain-code` |
| Request Schema | `ExplainCodeRequest` |
| Content Type | `application/json` |

## Request Parameters

The API accepts the following JSON fields:

| Field | Data Type | Required | Validation |
|---|---|---|---|
| `code` | String | Yes | Minimum 1 and maximum 20,000 characters |
| `language` | String | Yes | Minimum 1 and maximum 50 characters |
| `mode` | String | Yes | Must be `explain`, `debug`, or `optimize` |

### Supported Modes

- **explain:** Explains the submitted source code.
- **debug:** Helps identify errors in the submitted code.
- **optimize:** Helps improve the submitted code.

## Example Requests

### Valid Request

```json
{
  "code": "print('Hello World')",
  "language": "Python",
  "mode": "explain"
}
```

### Invalid Request

```json
{
  "code": "",
  "language": "Python",
  "mode": "translate"
}
```

The invalid request fails because:
- The `code` field is empty.
- `translate` is not a supported mode.

Invalid request data results in an HTTP `422 Unprocessable Entity` validation response.

## AI Provider Handling

The API uses two AI providers:

1. **Gemini:** Primary AI provider.
2. **Groq:** Fallback provider.

### Provider Workflow

- The request is first sent to Gemini.
- If Gemini fails, the system attempts to process the request using Groq.
- If both providers fail, the API returns HTTP `502 Bad Gateway`.

### Provider Error Response

```json
{
  "detail": "Both AI providers failed to analyze the code."
}
```

The API error response does not expose provider credentials or internal exception details.

## Security Considerations

- Never expose API keys or provider credentials in API responses.
- Do not include sensitive credentials in documentation examples.
- Avoid logging raw provider exceptions or sensitive request data.