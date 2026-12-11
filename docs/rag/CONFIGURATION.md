# RAG and AI Service Configuration Reference

This reference documents RAG settings and shared service authentication.
Sources: the three service `.env.example` files and their configuration code.

## 1. RAG and service-key environment variables

| Variable                 | Service                  | Required?                                                                          | Runtime default / example                                       | Valid range or rule                                                    | Effect                                                          | Secret? |
| ------------------------ | ------------------------ | ---------------------------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------- | ------- |
| RAG_ENABLED              | AI Service               | Optional                                                                           | false                                                           | true, 1, yes enable it (case-insensitive); other values disable it     | Enables RAG processing and RAG validation                       | No      |
| RAG_EMBEDDING_MODEL      | AI Service               | Optional                                                                           | text-embedding-004                                              | Must be supported by the configured embedding provider                 | Selects the embedding model                                     | No      |
| RAG_EMBEDDING_DIMENSIONS | AI Service               | Optional when RAG disabled                                                         | 768                                                             | Greater than 0 and at most 2000                                        | Sets embedding vector dimensions; must match the selected model | No      |
| RAG_EMBEDDING_BATCH_SIZE | AI Service               | Optional when RAG disabled                                                         | 32                                                              | Greater than 0                                                         | Sets embedding batch size                                       | No      |
| RAG_TOP_K                | AI Service               | Optional when RAG disabled                                                         | 4                                                               | Greater than 0 and no greater than RAG_MAX_TOP_K                       | Sets requested retrieval result count                           | No      |
| RAG_MAX_TOP_K            | AI Service               | Optional when RAG disabled                                                         | 10                                                              | Greater than 0                                                         | Caps retrieval result count                                     | No      |
| RAG_SIMILARITY_THRESHOLD | AI Service               | Optional when RAG disabled                                                         | 0.7                                                             | 0.0 through 1.0 inclusive                                              | Sets minimum retrieval similarity                               | No      |
| RAG_CHUNK_SIZE           | AI Service               | Optional when RAG disabled                                                         | 1000                                                            | Greater than 0                                                         | Sets document chunk size                                        | No      |
| RAG_CHUNK_OVERLAP        | AI Service               | Optional when RAG disabled                                                         | 200                                                             | At least 0 and less than RAG_CHUNK_SIZE                                | Sets overlap between adjacent chunks                            | No      |
| RAG_MAX_CONTEXT_SIZE     | AI Service               | Optional when RAG disabled                                                         | 4000                                                            | Greater than 0                                                         | Limits assembled RAG context size                               | No      |
| RAG_MAX_UPLOAD_BYTES     | AI Service               | Optional when RAG disabled                                                         | 10485760                                                        | Greater than 0; bytes                                                  | Limits accepted RAG document upload size                        | No      |
| AI_SERVICE_KEY           | AI Service               | Required for authenticated requests; required and non-placeholder when RAG enabled | Placeholder in AI Service example: your_internal_ai_service_key | Must be a shared non-empty secret; RAG rejects the example placeholder | Validates incoming x-service-key authentication                 | Yes     |
| AI_SERVICE_KEY           | User API (backend)       | Optional at startup; needed for authenticated AI Service calls                     | Placeholder in example: your_internal_ai_service_key            | Must match the AI Service key                                          | Sends the shared key to the AI Service                          | Yes     |
| AI_SERVICE_KEY           | Admin API (backendAdmin) | Needed for authenticated AI Service calls                                          | Placeholder in example: replace_with_shared_service_key         | Must match the AI Service key                                          | Sends the shared key to the AI Service                          | Yes     |

The RAG variables are defined in `ai_service/backend/.env.example`.
The User API and Admin API examples also define `AI_SERVICE_KEY`.
Use the same securely generated key for the AI Service and each caller.
Never use the example placeholders as production secrets.

`RAG_MAX_UPLOAD_BYTES` is compared with uploaded content UTF-8 byte length
by the chunking endpoint and is also the extractor package default maximum.

## 2. RAG validation and startup errors

RAG-specific validation runs only when RAG_ENABLED is enabled.

| Variable                 | Validation                    | Exact error                                                            |
| ------------------------ | ----------------------------- | ---------------------------------------------------------------------- |
| RAG_EMBEDDING_DIMENSIONS | Greater than 0                | RAG_EMBEDDING_DIMENSIONS must be greater than 0                        |
| RAG_EMBEDDING_DIMENSIONS | At most 2000                  | RAG_EMBEDDING_DIMENSIONS exceeds pgvector limit of 2000 for HNSW index |
| RAG_EMBEDDING_BATCH_SIZE | Greater than 0                | RAG_EMBEDDING_BATCH_SIZE must be greater than 0                        |
| RAG_TOP_K                | Greater than 0                | RAG_TOP_K must be greater than 0                                       |
| RAG_MAX_TOP_K            | Greater than 0                | RAG_MAX_TOP_K must be greater than 0                                   |
| RAG_TOP_K                | No greater than RAG_MAX_TOP_K | RAG_TOP_K cannot exceed RAG_MAX_TOP_K                                  |
| RAG_CHUNK_SIZE           | Greater than 0                | RAG_CHUNK_SIZE must be greater than 0                                  |
| RAG_CHUNK_OVERLAP        | At least 0                    | RAG_CHUNK_OVERLAP must be non-negative                                 |
| RAG_CHUNK_OVERLAP        | Less than RAG_CHUNK_SIZE      | RAG_CHUNK_OVERLAP must be less than RAG_CHUNK_SIZE                     |
| RAG_SIMILARITY_THRESHOLD | 0.0 through 1.0 inclusive     | RAG_SIMILARITY_THRESHOLD must be between 0.0 and 1.0                   |
| RAG_MAX_CONTEXT_SIZE     | Greater than 0                | RAG_MAX_CONTEXT_SIZE must be greater than 0                            |
| RAG_MAX_UPLOAD_BYTES     | Greater than 0                | RAG_MAX_UPLOAD_BYTES must be greater than 0                            |

When RAG is enabled, an empty AI_SERVICE_KEY or the placeholder
your_internal_ai_service_key causes this error:

AI_SERVICE_KEY must be configured with a valid, non-placeholder value when RAG_ENABLED is true.

The authentication dependency returns HTTP 503 with
AI service authentication is not configured.
when the service key is absent. It returns HTTP 401 with
Invalid service authentication.
when the supplied header is missing or does not match.
Key comparison uses hmac.compare_digest.

Numeric environment values are converted to integers or floats during
configuration loading. Malformed numeric strings can therefore raise
Python conversion exceptions before the validation messages above.

## 3. Other AI Service startup validation

GEMINI_API_KEY is required. If absent, validation raises:
GEMINI_API_KEY is required for the AI service.

MAX_ACTIVE_LESSON_JOBS defaults to 2 and must be at least 1.
Its error is:
MAX_ACTIVE_LESSON_JOBS must be at least 1.

PDF_MAX_BYTES defaults to 10485760, PDF_MAX_PAGES defaults to 50,
and PDF_TIMEOUT_SECONDS defaults to 10. Each must be greater than zero.
Errors:

- PDF_MAX_BYTES must be greater than 0
- PDF_MAX_PAGES must be greater than 0
- PDF_TIMEOUT_SECONDS must be greater than 0

## 4. Database ownership and least privilege

The current AI Service configuration does not define a direct PostgreSQL
connection. Database connections are configured by the Node Backend and
Admin Backend. Do not configure or grant database access to ai_service
based on assumptions.

If a future implementation requires direct database access, create a
dedicated non-superuser role. Grant only the schema usage and specific
table operations required by implemented queries. Do not grant ownership,
superuser, CREATEDB, CREATEROLE, or replication privileges. Determine
the exact tables and operations from migrations and queries before writing
GRANT statements.

## 5. References

- [Environment Variable Reference](../ENVIRONMENT.md)
- [Initial Setup Guide](../../initalSetup.md)
- AI Service example: `ai_service/backend/.env.example`
- User API example: `backend/.env.example`
- Admin API example: `backendAdmin/.env.example`
