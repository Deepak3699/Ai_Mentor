# AI Mentor AI Service Backend

The AI service is a FastAPI application used by AI Mentor to generate lesson scripts, narration audio, lesson videos, subtitles, transcripts, syllabi, quizzes, and flashcards.

For normal local development, use the repository-root npm commands. Direct Python startup is reserved for focused debugging.

## Technology stack

| Layer                         | Technology                           |
| ----------------------------- | ------------------------------------ |
| API framework                 | FastAPI and Uvicorn                  |
| Primary AI provider           | Google Gemini through `google-genai` |
| Optional fallback AI provider | Groq                                 |
| Text-to-speech                | Edge TTS through `edge-tts`          |
| Video processing              | FFmpeg                               |
| Optional cloud delivery       | Cloudinary                           |
| Optional avatar provider      | D-ID                                 |
| Testing                       | pytest and pytest-asyncio            |

## Project structure

```text
ai_service/
|-- backend/
|   |-- api.py
|   |-- config.py
|   |-- graceful_server.py
|   |-- avatar_service.py
|   |-- voices.py
|   |-- subtitles.py
|   |-- job_shutdown.py
|   |-- requirements.txt
|   |-- .env.example
|   `-- input/
|-- outputs/
|   |-- audio/
|   |-- text/
|   `-- video/
`-- tests/
```

Generated media is temporary when Cloudinary delivery succeeds. The service removes local audio, video, and subtitle files after a successful upload while retaining the generated transcript text used by the application.

## Prerequisites

The local environment requires:

- Python 3.11 available through `python`
- FFmpeg and ffprobe available on `PATH`
- Redis or Memurai listening on port `6379` for queued video generation
- `ai_service/backend/.env` with a real `GEMINI_API_KEY`

Node.js and npm are required for the repository-root setup and development commands.

## Installation

From the repository root, prepare only the AI service:

```bash
npm run setup:ai
```

The command:

- creates or reuses `ai_service/.venv`;
- installs `ai_service/backend/requirements.txt`;
- validates Python, FFmpeg, AI configuration names, AI imports, and Redis or Memurai availability;
- never prints secret values or overwrites an existing `.env` file.

To set up the complete repository, including all Node and React applications, run:

```bash
npm run setup
```

### Python Version

The AI service requires **Python 3.11**.

### Installing Dependencies

The setup command `npm run setup:ai` automatically installs the AI service production dependencies.

To install dependencies manually:

```bash
python -m pip install -r ai_service/backend/requirements.txt
```

To install development dependencies required for testing:

```bash
python -m pip install -r ai_service/backend/requirements-dev.txt
```

## Configuration

Create `ai_service/backend/.env` from `ai_service/backend/.env.example`.

| Variable                | Requirement                                     | Behavior when unavailable                                                            |
| ----------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------ |
| `GEMINI_API_KEY`        | Required                                        | Setup and AI startup fail with a clear error                                         |     |
| `GROQ_API_KEY`          | Optional                                        | Groq fallback is disabled                                                            |
| `CLOUDINARY_CLOUD_NAME` | Optional as part of the complete Cloudinary set | Cloud delivery is disabled when the set is incomplete                                |
| `CLOUDINARY_API_KEY`    | Optional as part of the complete Cloudinary set | Cloud delivery is disabled when the set is incomplete                                |
| `CLOUDINARY_API_SECRET` | Optional as part of the complete Cloudinary set | Cloud delivery is disabled when the set is incomplete                                |
| `DID_API_KEY`           | Optional                                        | D-ID avatar rendering is unavailable                                                 |
| `DID_API_URL`           | Optional                                        | Uses the service default when omitted                                                |
| `DID_SOURCE_URL`        | Optional                                        | D-ID rendering falls back to the local FFmpeg renderer                               |
| `AI_SERVICE_LOG_LEVEL`  | Optional                                        | Uses `INFO` by default; supports `DEBUG`, `INFO`, `WARNING`, `ERROR`, and `CRITICAL` |
| `LLM_TIMEOUT_SECONDS`   | Optional                                        | Sets the LLM call timeout in seconds; defaults to `60` when omitted                  |
| `GEMINI_MODEL`          | Optional                                        | Uses `gemini-2.5-flash` by default for general Gemini generation                     |
| `GEMINI_EXPLAIN_MODEL`  | Optional                                        | Uses `gemini-3.8-flash` by default for Gemini code explanations                      |
| `GROQ_MODEL`            | Optional                                        | Uses `llama-3.3-70b-versatile` by default for general Groq generation                |
| `GROQ_EXPLAIN_MODEL`    | Optional                                        | Uses `openai/gpt-oss-120b` by default for Groq code explanations                     |

Setup output reports only variable names and `<configured>` markers. Do not commit `.env` files or share credential values.

### Celebrity source videos

Place source video files in `ai_service/backend/input/`. File names must match the supported source name in lowercase. The service uses `modi.mp4` as the default local fallback when a requested source video is unavailable.

Only validated local files within the configured input directory are eligible for fallback rendering.

## Running the service

Start only the AI service:

```bash
npm run dev:ai
```

Start the complete product, including User, Admin, and AI services:

```bash
npm run dev
```

The development runner:

- labels AI output with `[AI/API]`;
- reports `Startup` and `Health` timing;
- reuses a healthy AI process already listening on port `8000`;
- stops only processes started by the current terminal when `Ctrl+C` is pressed.

The local AI API is available at `http://127.0.0.1:8000`. Interactive FastAPI documentation is available at `http://127.0.0.1:8000/docs`. The Node.js backend must use `AI_SERVICE_URL=http://127.0.0.1:8000`.

For direct debugging only, the underlying entry point is `ai_service/backend/graceful_server.py`.

## Main API routes

| Method | Route                           | Purpose                                                          |
| ------ | ------------------------------- | ---------------------------------------------------------------- |
| `GET`  | `/`                             | Public root endpoint confirming that the FastAPI application is responding; not a dedicated readiness or liveness check |
| `POST` | `/generate`                     | Queue lesson script, narration, video, and subtitle generation   |
| `POST` | `/generate-quiz`                | Generate a multiple-choice quiz from lesson text                 |
| `POST` | `/explain-code`                 | Explain, debug, or optimize submitted code                       |
| `GET`  | `/status/{job_id}`              | Return generation status and generated asset metadata            |
| `GET`  | `/transcript/{filename}`        | Return a generated transcript                                    |
| `POST` | `/generate-syllabus`            | Generate a structured course syllabus                            |
| `POST` | `/generate-flashcards`          | Generate study flashcards from a lesson transcript               |
| `POST` | `/chunk-text`                   | Preview structure-aware chunks for submitted document text       |
| `GET`  | `/voices`                       | Return available narration voices                                |
| `GET`  | `/video-stream/{filename}`      | Serve a local generated video when cloud delivery is unavailable |
| `GET`  | `/transcript-stream/{filename}` | Serve a local transcript file                                    |

Use the running service's FastAPI documentation for the current request and response schemas.

## Health, liveness, and readiness

### Root endpoint

The service exposes `GET /` as a public root endpoint. It confirms that the FastAPI application is responding.

Example successful response:

```json
{
  "message": "AI Lesson Generator Backend Running"
}
```

This endpoint does not perform dependency checks. A successful response does not guarantee that external providers, databases, or storage services are available.

### Liveness and readiness endpoints

The current implementation does not expose separate liveness or readiness endpoints. In particular, `/health`, `/live`, and `/ready` are not implemented routes.

Do not use the root endpoint as a complete readiness check. It only confirms that the application can respond to an HTTP request.

### Startup checks

The application performs the following checks during startup:

- **FFmpeg:** Runs `ffmpeg -version` to verify that FFmpeg is available. If the executable is missing or the check fails, startup raises an error.
- **RAG configuration:** When RAG is enabled, startup validates that the required service key is configured. Missing or placeholder configuration causes startup to fail.

These are startup validations, not HTTP readiness checks. They do not return a readiness-specific `503` response.

### Dependency checks

- **AI provider:** The Gemini client is initialized when its API key is configured. Provider availability is not verified through a dedicated startup health check. Actual provider errors can occur when a generation request is made.
- **Database:** No dedicated database connectivity or health check is implemented in the AI service.
- **Storage:** Cloudinary is optional. Its configuration is initialized when the required credentials are available. Upload failures are handled during upload operations, with local file or proxy fallback where supported. No dedicated storage readiness check is implemented.

### HTTP status examples

Successful root response (`200 OK`):

```json
{
  "message": "AI Lesson Generator Backend Running"
}
```

The OAuth middleware can return `503 Service Unavailable` when authentication configuration is missing:

```json
{
  "detail": "OAuth2 authentication is not configured"
}
```

It can also return `503 Service Unavailable` when the authentication provider is unavailable:

```json
{
  "detail": "Authentication provider unavailable"
}
```

These `503` responses describe authentication middleware failures. They are not readiness-check responses and must not be interpreted as health endpoint results.

### Security considerations

Health-related documentation and responses must not expose API keys, access tokens, database credentials, OAuth configuration values, or other secrets. The examples above contain only application messages and generic error descriptions.

The authenticated user API also exposes `POST /api/ai/chunk-text`, which proxies document text to the AI service and returns chunk metadata for testing. This preview endpoint does not save documents or create embeddings.

### Filtering voices

`GET /voices` returns every registered voice by default. Narrow the list with optional query parameters:

| Parameter  | Example             | Behavior                             |
| ---------- | ------------------- | ------------------------------------ |
| `language` | `?language=Spanish` | Only voices whose `language` matches |
| `gender`   | `?gender=Female`    | Only voices whose `gender` matches   |

- Matching is case-insensitive, so `?language=spanish` and `?language=Spanish` are equivalent.
- When both parameters are given, a voice must match both: `?language=English&gender=Male`.
- A value that matches no voice is not an error. The service responds with HTTP 200 and `{"voices": []}`.
- An empty parameter (`?language=`) is treated as if it were omitted.

```bash
curl "http://localhost:8000/voices?language=English&gender=Female"
```

## Generation workflow

1. Validate the lesson request.
2. Generate the lesson script with Gemini.
3. Use Groq only when it is configured and the primary provider fails.
4. Save the transcript text.
5. Generate narration with Edge TTS.
6. Attempt D-ID rendering when its configuration is available.
7. Use the local FFmpeg renderer when D-ID is unavailable or fails.
8. Generate subtitle files.
9. Upload video and subtitles to Cloudinary when the full Cloudinary configuration is available.
10. Return asset metadata and remove temporary local media after successful cloud delivery.

The Node.js backend uses Redis or Memurai to queue and track video-generation work.

## Logging and sensitive data

The AI service uses Python's standard logging system. Configure logging verbosity through the `AI_SERVICE_LOG_LEVEL` environment variable in the AI service environment. The default level is `INFO`.

For example, add the following to `ai_service/backend/.env`:

```env
AI_SERVICE_LOG_LEVEL=INFO
```

Supported levels are `DEBUG`, `INFO`, `WARNING`, `ERROR`, and `CRITICAL`.

### Logging safety

- Do not log full request payloads, user learning preferences, generated lesson scripts, or other user-provided content.
- Do not log raw provider exception messages, which may contain request or response data.
- Prefer safe operational metadata, such as job identifiers, provider names, processing stages, statuses, and word counts.
- Keep failure messages generic; do not expose internal exception details to API clients.
- Review both log messages and their metadata for sensitive values when adding logging statements.
- Add log-capture regression tests when changing logging or error handling.

## Testing

Run the focused AI-service tests from the repository root with the isolated environment:

```bash
ai_service\.venv\Scripts\python.exe -m pytest -q ai_service/tests
```

For API exploration, start the service and open the FastAPI documentation at `http://127.0.0.1:8000/docs`.

## Troubleshooting

| Problem                                | Resolution                                                                                                             |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| AI environment file is missing         | Copy `ai_service/backend/.env.example` to `ai_service/backend/.env`, add `GEMINI_API_KEY`, then run `npm run setup:ai` |
| `GEMINI_API_KEY` is not configured     | Add a real Gemini key without sharing it, then rerun setup                                                             |
| FFmpeg or ffprobe is unavailable       | Install FFmpeg (includes ffprobe), ensure both are on `PATH`, restart the terminal, and run `npm run setup:ai`         |
| Redis or Memurai warning               | Start a Redis-compatible service on port `6379`; queued video generation requires it                                   |
| D-ID configuration is missing          | The service uses the local FFmpeg fallback renderer                                                                    |
| Cloudinary configuration is incomplete | Cloud delivery is disabled and the supported local delivery path is used                                               |
| Video remains in processing state      | Review `[AI/API]` output and the User API queue logs for the first failed generation step                              |

## Security notes

Lesson, syllabus, quiz, and flashcard generation send fixed task instructions in
the provider's system-instruction field and caller-controlled values as a
separate, JSON-serialized user message. The system instructions tell the model
to treat JSON values as untrusted content rather than instructions. JSON
serialization preserves input as data but cannot guarantee resistance to every
prompt injection.

Lesson preferences are validated against the supported fields
`explanation_type`, `learning_style`, `teaching_pace`, `example_type`, and
`focus_area`; unknown keys are rejected.

- Never commit `.env` files, provider keys, database credentials, or generated authentication tokens.
- Do not print raw request objects, generated secrets, full credential values, or provider authorization headers.
- Keep celebrity source selection restricted to validated files inside the configured input directory.
