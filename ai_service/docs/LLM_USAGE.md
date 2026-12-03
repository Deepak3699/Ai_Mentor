# LLM Usage Documentation

## 1. Overview

The AI service uses Large Language Models (LLMs) to generate lesson scripts, syllabuses, quizzes, flashcards, and code explanations.

The service supports two providers:

- **Google Gemini:** Primary LLM provider.
- **Groq:** Optional fallback provider.

The provider manager controls which provider is used. The target endpoints do not expose a request parameter for selecting the provider.

This document describes the five LLM-related endpoints:

| Endpoint               | Method | Purpose                                    |
| ---------------------- | ------ | ------------------------------------------ |
| `/generate`            | POST   | Generate a lesson and its associated media |
| `/generate-syllabus`   | POST   | Generate a course syllabus                 |
| `/generate-quiz`       | POST   | Generate a quiz from lesson content        |
| `/generate-flashcards` | POST   | Generate flashcards from a transcript      |
| `/explain-code`        | POST   | Explain, debug, or optimize code           |

These routes are registered directly without an additional API URL prefix.

## 2. LLM Providers

### 2.1 Google Gemini — Primary Provider

Gemini is the primary provider used by the service.

The service creates a Gemini client when `GEMINI_API_KEY` is configured. The general generation model is controlled by `GEMINI_MODEL`.

Code explanation uses a separate model configured through `GEMINI_EXPLAIN_MODEL`.

### 2.2 Groq — Optional Fallback Provider

Groq is an optional fallback provider. It is enabled when `GROQ_API_KEY` is configured.

The general Groq model is controlled by `GROQ_MODEL`. Code explanation uses `GROQ_EXPLAIN_MODEL`.

When Groq is not configured, the service operates with Gemini as its only LLM provider. If a provider operation fails, fallback behaviour depends on the endpoint and its provider-manager implementation.

## 3. Environment Configuration

Configure the following variables in the AI service environment. The example configuration is located at:

`ai_service/backend/.env.example`

| Variable               | Purpose                             | Default or requirement                    |
| ---------------------- | ----------------------------------- | ----------------------------------------- |
| `GEMINI_API_KEY`       | Authenticates requests to Gemini    | Required                                  |
| `GEMINI_MODEL`         | General Gemini generation model     | `gemini-2.5-flash`                        |
| `GEMINI_EXPLAIN_MODEL` | Gemini model for code explanation   | `gemini-3.8-flash`                        |
| `GROQ_API_KEY`         | Enables and authenticates Groq      | Optional                                  |
| `GROQ_MODEL`           | General Groq generation model       | `llama-3.3-70b-versatile`                 |
| `GROQ_EXPLAIN_MODEL`   | Groq model for code explanation     | `openai/gpt-oss-120b` when unset or blank |
| `LLM_TIMEOUT_SECONDS`  | Provider request timeout in seconds | `60`                                      |

The model configuration values can be overridden through environment variables. The application uses the configured defaults when optional model values are not supplied.

### Supporting service settings

| Variable                 | Purpose                                                           | Default             |
| ------------------------ | ----------------------------------------------------------------- | ------------------- |
| `MAX_ACTIVE_LESSON_JOBS` | Maximum number of active lesson-generation jobs                   | `2`                 |
| `AI_SERVICE_KEY`         | Internal authentication key for requests from the Node.js backend | No default provided |

`MAX_ACTIVE_LESSON_JOBS` controls lesson-job concurrency; it is not an LLM model setting.

Other settings, such as Cloudinary, D-ID, and RAG configuration, support separate service features and are not LLM provider-selection settings.

## 4. Endpoint Details

### 4.1 Generate Lesson

**Route:** `POST /generate`

**Purpose:** Starts lesson generation. The endpoint queues the work and processes it as a background job.

**Request fields:**

| Field          | Description                                  |
| -------------- | -------------------------------------------- |
| `course`       | Required course name                         |
| `topic`        | Required lesson topic                        |
| `celebrity`    | Optional avatar selection; default is `modi` |
| `language`     | Optional language; default is `English`      |
| `preferences`  | Optional generation preferences              |
| `voice_id`     | Optional voice identifier                    |
| `gender`       | Optional voice gender                        |
| `speech_rate`  | Optional speech rate; default is `+0%`       |
| `speech_pitch` | Optional speech pitch; default is `+0Hz`     |

**LLM behaviour:**

- Gemini is tried first to generate the lesson script.
- Groq is used as a fallback when available and when the Gemini generation fails.
- The generated script is validated before it is used by the lesson pipeline.
- The pipeline also performs non-LLM work, including text-to-speech, avatar/video generation, subtitles, and storage.

**Response behaviour:**

The endpoint returns job information, including:

- `status`
- `filename`
- `text_file`
- `audio_file`
- `jobId`
- `cached`

A cached result is returned when available. Otherwise, the endpoint queues a background job and returns a processing status.

**Failure behaviour:**

- Returns HTTP 503 if the service is shutting down.
- Returns HTTP 503 if the lesson-generation queue is busy.
- A failure during background generation is handled by the job pipeline; it is not necessarily returned as an immediate HTTP error from the initial request.

### 4.2 Generate Syllabus

**Route:** `POST /generate-syllabus`

**Purpose:** Generates a syllabus for a course.

**Request fields:**

| Field          | Description              |
| -------------- | ------------------------ |
| `course_title` | Required course title    |
| `category`     | Optional course category |

**LLM behaviour:**

- Gemini is tried first.
- Groq is used as a fallback if the Gemini operation fails and Groq is available.
- The generated response is parsed as JSON. Markdown code fences are removed before parsing.

**Response:** A generated syllabus returned as structured JSON.

**Failure behaviour:**

If syllabus generation fails through the available providers, the service raises HTTP 503 with the message `Failed to generate syllabus`. Invalid JSON can also cause a provider-generation attempt to fail.

### 4.3 Generate Quiz

**Route:** `POST /generate-quiz`

**Purpose:** Generates quiz questions using lesson content.

**Request fields:**

| Field    | Description             |
| -------- | ----------------------- |
| `lesson` | Required lesson content |

**LLM behaviour:**

- Gemini is tried first, followed by Groq when the first attempt fails and fallback is available.
- The generation process allows up to two attempts.
- The generated quiz is parsed and validated.

**Expected response structure:**

The response contains a `questions` array. The generation logic expects:

- Exactly 4 questions.
- 4 options for each question.
- A `correct_index` between `0` and `3` for each question.

**Failure behaviour:**

If generation, parsing, or validation fails after the available attempts, the provider manager returns an empty questions array:

`{"questions": []}`

### 4.4 Generate Flashcards

**Route:** `POST /generate-flashcards`

**Purpose:** Generates flashcards from lesson transcript content.

**Request fields:**

| Field        | Description                                                                      |
| ------------ | -------------------------------------------------------------------------------- |
| `transcript` | Required transcript content                                                      |
| `count`      | Requested number of flashcards; defaults to `5` and must be between `5` and `10` |

**LLM behaviour:**

- Gemini is tried first.
- Groq is attempted as a fallback when its client is configured.
- The generation process allows up to two attempts.
- The result is checked for the requested number of cards and unique front text.

**Expected response structure:**

The response is a list of flashcards. Each flashcard contains:

| Field   | Description                        |
| ------- | ---------------------------------- |
| `id`    | Sequential flashcard identifier    |
| `front` | Front side or question             |
| `back`  | Answer or explanation              |
| `hint`  | Hint associated with the flashcard |

**Failure behaviour:**

If the available generation attempts fail, the endpoint raises HTTP 503 with the message `Failed to generate flashcards`.

### 4.5 Explain Code

**Route:** `POST /explain-code`

**Purpose:** Explains code, identifies problems, or suggests improvements.

**Request fields:**

| Field      | Description                                           |
| ---------- | ----------------------------------------------------- |
| `code`     | Required source code                                  |
| `language` | Required programming language                         |
| `mode`     | Required operation: `explain`, `debug`, or `optimize` |

**LLM behaviour:**

- Gemini is tried first using `GEMINI_EXPLAIN_MODEL`.
- Groq is used as a fallback when available, using `GROQ_EXPLAIN_MODEL`.
- The provider parses the generated JSON and checks for the required response fields.

**Expected response fields:**

- `summary`
- `explanation`
- `issues`
- `suggested_code`
- `time_complexity`
- `space_complexity`

**Failure behaviour:**

If both AI providers fail to analyze the code, the service raises HTTP 502 with the message:

`Both AI providers failed to analyze the code.`

## 5. Endpoint Comparison

| Endpoint               | Primary model setting  | Fallback model setting | Failure behaviour                                                                       |
| ---------------------- | ---------------------- | ---------------------- | --------------------------------------------------------------------------------------- |
| `/generate`            | `GEMINI_MODEL`         | `GROQ_MODEL`           | Queue errors return 503; background generation failures are handled by the job pipeline |
| `/generate-syllabus`   | `GEMINI_MODEL`         | `GROQ_MODEL`           | HTTP 503 if generation fails                                                            |
| `/generate-quiz`       | `GEMINI_MODEL`         | `GROQ_MODEL`           | Returns an empty `questions` array after failed attempts                                |
| `/generate-flashcards` | `GEMINI_MODEL`         | `GROQ_MODEL`           | HTTP 503 if generation fails                                                            |
| `/explain-code`        | `GEMINI_EXPLAIN_MODEL` | `GROQ_EXPLAIN_MODEL`   | HTTP 502 if both providers fail                                                         |

## 6. Timeout and Validation

The provider timeout is controlled by `LLM_TIMEOUT_SECONDS`, which defaults to 60 seconds.

Generated content is also checked before it is returned or used:

- JSON responses must be parseable where structured output is expected.
- Quiz questions and options must satisfy the expected structure.
- Flashcards must satisfy the expected field constraints and requested count.
- Lesson scripts must be non-empty strings and must not exceed 10,000 characters.
- Code explanation responses must include the required response fields.

A provider response that cannot be parsed or does not satisfy the expected validation rules may be treated as a failed generation attempt.

## 7. Troubleshooting

| Problem                                  | What to check                                                       |
| ---------------------------------------- | ------------------------------------------------------------------- |
| Gemini client is unavailable             | Check that `GEMINI_API_KEY` is configured                           |
| Groq fallback is unavailable             | Check that `GROQ_API_KEY` is configured                             |
| Provider request times out               | Check provider connectivity and `LLM_TIMEOUT_SECONDS`               |
| Syllabus or quiz output cannot be parsed | Check whether the provider returned valid JSON                      |
| Flashcard generation fails               | Check the transcript, requested count, and generated card structure |
| Lesson generation is busy                | Check active lesson jobs and `MAX_ACTIVE_LESSON_JOBS`               |
| Code explanation fails                   | Check both provider keys and the configured explanation models      |

## 8. Summary

Gemini is the primary LLM provider for the five documented endpoints. Groq provides optional fallback generation when configured. General generation and code explanation use separate model settings. Each endpoint validates its generated output and handles failures according to its own implementation.
