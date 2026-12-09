# AI Mentor – Voice API Documentation

## 1. Overview

The AI Mentor backend provides an API endpoint to retrieve available text-to-speech (TTS) voices.

The endpoint supports optional filtering by language and gender. Voice information is maintained in a predefined registry in `backend/voices.py`.

## 2. Voice List Endpoint

### Endpoint Details

| Property | Value |
|---|---|
| HTTP Method | GET |
| Endpoint | `/voices` |
| Authentication | OAuth2 Bearer token |
| Response Format | JSON |
| Purpose | Retrieve available voices |

The endpoint is registered through the API v1 router and mounted directly in the FastAPI application without an additional URL prefix.

### Request Parameters

The endpoint accepts two optional query parameters.

| Parameter | Data Type | Required | Minimum Length | Maximum Length |
|---|---|---|---:|---:|
| `language` | String | No | 1 | 50 |
| `gender` | String | No | 1 | 20 |

Both parameters can be used independently or together.

### Request Examples

Retrieve all available voices:

```http
GET /voices
```

Filter by language:

```http
GET /voices?language=English
```

Filter by gender:

```http
GET /voices?gender=Female
```

Filter by both language and gender:

```http
GET /voices?language=English&gender=Female
```

## 3. Response Schema

The endpoint returns a JSON object containing a `voices` array.

Each voice object contains the following fields:

| Field | Data Type | Description |
|---|---|---|
| `voice_id` | String | Unique identifier of the voice |
| `name` | String | Display name of the voice |
| `gender` | String | Voice gender |
| `language` | String | Language supported by the voice |
| `accent` | String | Regional accent |
| `description` | String | Description of the voice |

### Example Response

The following example uses placeholder values to illustrate the response structure.

```json
{
  "voices": [
    {
      "voice_id": "<voice-id>",
      "name": "<voice-name>",
      "gender": "<gender>",
      "language": "<language>",
      "accent": "<accent>",
      "description": "<voice-description>"
    }
  ]
}
```

### Empty Response

When no voices match the requested filters, the endpoint returns an empty array.

```json
{
  "voices": []
}
```

An empty result is not treated as an error.

## 4. Available Voice Registry

The backend currently defines ten voices in `VOICE_REGISTRY`.

| Voice ID | Name | Gender | Language | Accent |
|---|---|---|---|---|
| `en-US-GuyNeural` | Guy | Male | English | US |
| `en-US-AriaNeural` | Aria | Female | English | US |
| `en-GB-RyanNeural` | Ryan | Male | English | UK |
| `en-GB-SoniaNeural` | Sonia | Female | English | UK |
| `en-IN-PrabhatNeural` | Prabhat | Male | English | India |
| `en-IN-NeerjaNeural` | Neerja | Female | English | India |
| `es-ES-AlvaroNeural` | Alvaro | Male | Spanish | Spain |
| `es-ES-ElviraNeural` | Elvira | Female | Spanish | Spain |
| `fr-FR-HenriNeural` | Henri | Male | French | France |
| `fr-FR-DeniseNeural` | Denise | Female | French | France |

The registry is defined locally in `backend/voices.py`.

## 5. Filtering Behavior

Voice filtering is implemented by the `get_all_voices()` function.

### Language Filtering

The `language` parameter filters voices by their language.

Example:

```http
GET /voices?language=Spanish
```

Returns the Spanish voices.

### Gender Filtering

The `gender` parameter filters voices by gender.

Example:

```http
GET /voices?gender=Female
```

Returns female voices.

### Combined Filtering

When both parameters are supplied, they are combined using AND logic.

Example:

```http
GET /voices?language=French&gender=Female
```

Only voices matching both conditions are returned.

### Case Sensitivity

Filtering is case-insensitive and ignores leading and trailing whitespace.

For example, the following requests produce equivalent filtering results:

```http
GET /voices?language=English&gender=Female
```

```http
GET /voices?language=english&gender=female
```

```http
GET /voices?language=%20English%20&gender=%20Female%20
```

### Unsupported Filter Values

If a language or gender does not match any registry entry, the endpoint returns:

```json
{
  "voices": []
}
```

The endpoint does not raise an error simply because a filter value has no matches.

## 6. Provider Dependencies and Fallback Behavior

### Voice Listing

The voice-list endpoint uses a predefined local registry.

Its retrieval flow is:

```text
GET /voices
     |
     v
get_voices()
     |
     v
get_all_voices()
     |
     v
VOICE_REGISTRY
     |
     v
Apply optional filters
     |
     v
Return JSON response
```

Important details:

- The voice list is not dynamically fetched from an external provider.
- The endpoint does not make a provider API request to retrieve available voices.
- Voice metadata is maintained in the local `VOICE_REGISTRY`.
- No provider fallback is implemented or required for this listing operation.
- An empty matching result returns an empty `voices` array.

### Default Voice Fallback

The backend also provides a separate function:

```python
get_voice(voice_id)
```

This function validates a selected voice ID.

The default voice is:

```text
en-US-GuyNeural
```

If the supplied voice ID is empty or is not present in the registry, the function returns the default voice ID.

This fallback behavior applies to voice selection and validation. It should not be confused with the `/voices` listing endpoint.

## 7. Authentication

The FastAPI application registers OAuth2 authentication middleware.

The `/voices` endpoint is not excluded from authentication.

Requests must include a valid Bearer access token with the configured required scope.

Example:

```http
GET /voices
Authorization: Bearer <access-token>
```

The middleware validates the token using the configured OAuth issuer, audience, and JWKS endpoint.

### Authentication Error Responses

| HTTP Status | Description |
|---|---|
| `401 Unauthorized` | Missing, invalid, or expired access token |
| `403 Forbidden` | Token does not contain the required scope |
| `503 Service Unavailable` | OAuth2 authentication is not configured or the authentication provider is unavailable |

These responses are generated by the application authentication middleware, not by the voice-list function itself.

## 8. Validation Errors

The endpoint validates the query parameter lengths.

| Parameter | Invalid Condition |
|---|---|
| `language` | Empty value or more than 50 characters |
| `gender` | Empty value or more than 20 characters |

Invalid query parameters are rejected by FastAPI request validation.

The expected response status is:

```http
422 Unprocessable Entity
```

## 9. Error and Availability Behavior

The voice-list implementation uses an in-memory registry and does not depend on an external voice-list provider.

Therefore:

- If matching voices exist, they are returned.
- If no matching voices exist, an empty array is returned.
- If an external TTS provider is unavailable, the listing function itself does not perform a provider request and therefore does not generate a provider-unavailable response.
- If OAuth2 authentication is unavailable or misconfigured, the middleware can return HTTP 503 before the endpoint executes.

## 10. Implementation References

The following files implement the documented behavior:

| File | Responsibility |
|---|---|
| `ai_service/backend/api/v1/endpoints/voices.py` | Defines the GET `/voices` endpoint and query parameters |
| `ai_service/backend/voices.py` | Contains the voice registry, filtering logic, and default voice fallback |
| `ai_service/backend/api/v1/router.py` | Registers the voice endpoint router |
| `ai_service/backend/main.py` | Creates the FastAPI application and mounts the API router |
| `ai_service/backend/oauth_auth.py` | Implements OAuth2 authentication middleware |
| `ai_service/tests/test_voices.py` | Tests registry metadata, filtering, fallback, and endpoint behavior |

## 11. Verification

The existing voice tests cover:

- Complete metadata for registered voices.
- Default voice availability.
- Fallback for missing or unknown voice IDs.
- Retrieval without filters.
- Filtering by language.
- Filtering by gender.
- Combined AND filtering.
- Case-insensitive filtering.
- Whitespace trimming.
- Empty results for unsupported filter values.
- Protection against registry mutation during filtering.
- Endpoint query parameter availability.

The documentation reflects the implementation and test behavior of the voice-list functionality.