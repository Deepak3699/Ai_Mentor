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
- FFmpeg available on `PATH`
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
| ----------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------ | --- |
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
| `GET`  | `/`                             | Basic service response used for readiness checks                 |
| `POST` | `/generate`                     | Queue lesson script, narration, video, and subtitle generation   |
| `POST` | `/generate-quiz`                | Generate a multiple-choice quiz from lesson text                 |
| `POST` | `/explain-code`                 | Explain, debug, or optimize submitted code                       |
| `GET`  | `/status/{job_id}`              | Return generation status and generated asset metadata            |
| `GET`  | `/transcript/{filename}`        | Return a generated transcript                                    |
| `POST` | `/generate-syllabus`            | Generate a structured course syllabus                            |
| `POST` | `/generate-flashcards`          | Generate study flashcards from a lesson transcript               |
| `GET`  | `/voices`                       | Return available narration voices                                |
| `GET`  | `/video-stream/{filename}`      | Serve a local generated video when cloud delivery is unavailable |
| `GET`  | `/transcript-stream/{filename}` | Serve a local transcript file                                    |

Use the running service's FastAPI documentation for the current request and response schemas.

## Endpoint Documentation

All three endpoints accept JSON request bodies.

**Common validation behavior:**

- Unknown request fields are rejected.
- Required string fields cannot be empty.
- Strings containing only whitespace are rejected.
- Invalid request bodies return HTTP `422 Unprocessable Entity`.
- The examples below use placeholder educational content only.

### 1. Generate Syllabus

**Endpoint:** `POST /generate-syllabus`

Generates a structured course syllabus using Gemini, with Groq as a fallback provider.

**Request body:**

```json
{
  "course_title": "Introduction to Python",
  "category": "Programming"
}
```

**Request fields:**

| Field          | Type           | Required | Constraints            |
| -------------- | -------------- | -------- | ---------------------- |
| `course_title` | string         | Yes      | 1–100 characters       |
| `category`     | string or null | No       | Maximum 100 characters |

`category` defaults to `null` when omitted.

**Successful response example (200):**

```json
{
  "modules": [
    {
      "title": "Introduction to Python",
      "lessons": [
        {
          "title": "What is Python?",
          "duration": "5 mins",
          "type": "video"
        }
      ]
    }
  ]
}
```

The response contains a `modules` array. Each module contains a title and lessons. Each lesson includes a title, duration, and type.

**Validation error example (422):**

Sending an empty `course_title`:

```json
{
  "course_title": "",
  "category": "Programming"
}
```

Example error response:

```json
{
  "detail": [
    {
      "type": "value_error",
      "loc": ["body", "course_title"],
      "msg": "Value error, Field must not be empty or whitespace-only",
      "input": "",
      "ctx": {
        "error": {}
      }
    }
  ]
}
```

**Provider failure (503):**

If both Gemini and Groq fail, the endpoint returns:

```json
{
  "detail": "Failed to generate syllabus"
}
```

### 2. Generate Quiz

**Endpoint:** `POST /generate-quiz`

Generates a multiple-choice quiz from lesson text.

**Request body:**

```json
{
  "lesson": "Python is a programming language. It supports variables, loops, functions, and object-oriented programming."
}
```

**Request fields:**

| Field    | Type   | Required | Constraints         |
| -------- | ------ | -------- | ------------------- |
| `lesson` | string | Yes      | 1–30,000 characters |

**Successful response example (200):**

```json
{
  "questions": [
    {
      "question": "What is Python?",
      "options": ["A programming language", "A database", "An operating system", "A web browser"],
      "correct_index": 0,
      "explanation": "Python is a general-purpose programming language."
    }
  ]
}
```

The following is an abbreviated example. The actual generated quiz contains exactly 4 questions. Each question contains exactly 4 options, and `correct_index` must be between `0` and `3`.

**Validation error example (422):**

Sending an empty lesson:

```json
{
  "lesson": ""
}
```

Example error response:

```json
{
  "detail": [
    {
      "type": "value_error",
      "loc": ["body", "lesson"],
      "msg": "Value error, Field must not be empty or whitespace-only",
      "input": "",
      "ctx": {
        "error": {}
      }
    }
  ]
}
```

**Provider failure behavior:**

If quiz generation fails after the configured attempts, the implementation returns an empty quiz:

```json
{
  "questions": []
}
```

This is returned as a normal response rather than an HTTP 503 error.

### 3. Generate Flashcards

**Endpoint:** `POST /generate-flashcards`

Generates study flashcards from a lesson transcript using Gemini, with Groq fallback when available.

**Request body:**

```json
{
  "transcript": "Python supports variables, data types, loops, and functions.",
  "count": 5
}
```

**Request fields:**

| Field        | Type    | Required | Constraints                      |
| ------------ | ------- | -------- | -------------------------------- |
| `transcript` | string  | Yes      | 1–30,000 characters              |
| `count`      | integer | No       | Minimum 5, maximum 10; default 5 |

The following is an abbreviated example. The actual API response contains exactly the number of flashcards requested through the `count` field.

**Successful response example (200):**

```json
[
  {
    "id": 1,
    "front": "What is Python?",
    "back": "A general-purpose programming language.",
    "hint": "Think of a language used for coding."
  },
  {
    "id": 2,
    "front": "What is a variable?",
    "back": "A named storage location for a value.",
    "hint": "Think about storing information."
  }
]
```

The actual response contains exactly the number of cards requested. Each card has a unique front, and IDs are assigned sequentially starting from 1.

**Response field constraints:**

| Field   | Type    | Constraints        |
| ------- | ------- | ------------------ |
| `id`    | integer | Minimum 1          |
| `front` | string  | 1–500 characters   |
| `back`  | string  | 1–2,000 characters |
| `hint`  | string  | 1–300 characters   |

**Validation error example (422):**

Requesting fewer than 5 flashcards:

```json
{
  "transcript": "A sample educational transcript.",
  "count": 4
}
```

Example error response:

```json
{
  "detail": [
    {
      "type": "greater_than_equal",
      "loc": ["body", "count"],
      "msg": "Input should be greater than or equal to 5",
      "input": 4
    }
  ]
}
```

**Provider failure (503):**

If flashcard generation fails after the configured attempts, the endpoint returns:

```json
{
  "detail": "Failed to generate flashcards"
}
```

### Additional Notes

- FastAPI performs request validation before calling the endpoint logic.
- HTTP `422` indicates invalid request data.
- HTTP `503` indicates provider failure for syllabus and flashcard generation.
- Quiz generation uses an empty `questions` array when generation fails, rather than returning HTTP `503`.
- Provider credentials and API keys must be configured through environment variables. Never include real credentials or learner information in documentation examples.
- For the complete generated API specification, visit `http://127.0.0.1:8000/docs` when the service is running.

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
| FFmpeg is unavailable                  | Install FFmpeg, ensure it is on `PATH`, restart the terminal, and run `npm run setup:ai`                               |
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
