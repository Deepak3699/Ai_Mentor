AI Service API Reference

Overview

The AI Mentor AI Service is a FastAPI application responsible for generating lesson scripts, narration audio, lesson videos, subtitles, transcripts, syllabi, quizzes, flashcards, code explanations, and assistant responses.

The service exposes HTTP API endpoints for the AI Mentor application.

Base URL

For local development:

"http://127.0.0.1:8000"

Interactive API Documentation

FastAPI automatically generates interactive API documentation.

- Swagger UI: "http://127.0.0.1:8000/docs" (http://127.0.0.1:8000/docs)
- ReDoc: "http://127.0.0.1:8000/redoc" (http://127.0.0.1:8000/redoc)
- OpenAPI JSON: "http://127.0.0.1:8000/openapi.json" (http://127.0.0.1:8000/openapi.json)

Source of Truth

The generated FastAPI OpenAPI schema is the source of truth for the API.

Use "/openapi.json" to verify the current endpoint paths, HTTP methods, request parameters, response schemas, and security requirements.

This document provides a human-readable index and links to the generated API documentation. It should not replace the generated OpenAPI schema.

API Endpoints

The following endpoints are registered through the API v1 router.

Method| Endpoint| Purpose
GET| "/"| Basic service readiness response
GET| "/voices"| Retrieve available narration voices
POST| "/generate-syllabus"| Generate a structured course syllabus
POST| "/generate-quiz"| Generate a multiple-choice quiz
POST| "/generate-flashcards"| Generate study flashcards
POST| "/explain-code"| Explain, debug, or optimize code
POST| "/generate"| Queue lesson generation
GET| "/status/{job_id}"| Retrieve generation job status
GET| "/transcript/{filename}"| Retrieve a generated transcript
POST| "/generate-summary"| Generate a summary
POST| "/assistant/chat"| Generate an AI assistant response

Authentication: The "/assistant/chat" endpoint requires service-key verification.

Static File Routes

The application also mounts the following static file routes:

Method| Route| Purpose
GET| "/video-stream/{filename}"| Serve a locally generated video
GET| "/transcript-stream/{filename}"| Serve a local transcript file

Endpoint Documentation Links

- "Swagger UI – Interactive API Explorer" (http://127.0.0.1:8000/docs)
- "ReDoc – API Reference" (http://127.0.0.1:8000/redoc)
- "OpenAPI JSON Schema" (http://127.0.0.1:8000/openapi.json)

These local links are available when the AI service is running.

Request and Response Schemas

Refer to the generated OpenAPI documentation for the latest request parameters, validation rules, response models, and error responses.

Running the AI Service

From the repository root, run:

npm run dev:ai

The service runs locally at:

"http://127.0.0.1:8000"

For additional setup and configuration instructions, see the "AI Service README" (../../ai_service/README.md).