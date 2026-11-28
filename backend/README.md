# EqualStart backend

## Course-first API (active work)

Shared models: app/schemas.py and frontend/src/api/course-types.ts (re-exported
by types.ts). See CONTRACT.md for the exact implemented/planned route split.

The Java learning flow is available through the student and module routes. Create
a student with the course ID, answer the diagnostic until the next question is null,
and select a concept returned by priorities. Submit practice answers until `next`
is `reflect`, then submit reflection text to receive the fresh reassessment.
Use the new question ID for reassessment and GET student progress to display evidence.
Keep submission IDs stable for retries. Bedrock can tailor the reflection cue for
a live course. A provider failure still allows the student to finish the module.

Implemented: POST /api/courses (multipart `pdf`) and GET /api/courses/{course_id}.
PDFs are bounded to 8 MiB, 20 pages and 40000 extracted characters. Use the six-slide
excerpt documented in demo/README.md. The original 1069-page PDF exceeds the MVP limit.

The response distinguishes taught/prerequisite and explicit/inferred, preserves
physical PDF page versus printed source-slide references and validates exact source
excerpts with whitespace normalization. Generated dependencies must be acyclic.
Metadata-only or scanned PDFs fail with pdf_no_text; encrypted PDFs are rejected.

To upload from PowerShell after starting the backend:

```powershell
curl.exe -F "pdf=@../demo/java_course_excerpt.pdf" http://127.0.0.1:8000/api/courses
```

Live analysis requires PRICE_MID_IN/OUT (verified EUR per million tokens) and a
configured model/provider. Without them the response is 503 llm_unavailable.
Course analysis is not silently mocked, even when the legacy MOCK_LLM flag is set.
To explicitly request a saved result for the exact same PDF, append ?use_cached=true;
analysis_source then reads cached. SQLite stores valid results for restart/retrieval.

Validation: 12 backend tests pass, including synthetic PDF extraction, provenance,
cycles, invalid/encrypted/oversized documents, cache matching and restart persistence.
Course tests stub AI inference; live course-analysis quality is not yet verified.
Shared TypeScript models pass standalone strict compilation.

## Run and test

From the repository root, install the locked Python 3.12+ environment:

```powershell
uv sync --project backend --locked
cd backend
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

In a second terminal, from backend/:

```powershell
uv run pytest -q
```

Available routes: GET /api/health, GET /api/modes, GET /api/packs/{pack_id},
POST /api/sessions and GET /api/sessions/{id}. Interactive API: /docs.
Session creation supports upload/readiness entry and persists initial snapshots/events.
POST /api/sessions/{id}/attempt accepts exactly one multipart field: text,
demo_attempt_id or image (JPG/PNG, at most 1600px, total request at most 4MiB).
GET /api/cost reports logged costs. Diagnosis advances upload to confirm; subsequent
learning actions remain pending. Health reports configured provider, not successful inference.
MOCK_LLM=1 supports the five exact demo attempts, visibly marked as fixtures; arbitrary
work/photos fail explicitly rather than inventing a diagnosis. This is not the full mock loop.

Root .env is loaded without overriding process environment. No credential values are logged.
DB_PATH defaults to equalstart.db at repository root. CORS_ORIGINS defaults to
http://localhost:5173. Keep database and .env out of Git.

An explicit live smoke test sends a fixed READY prompt, with at most 32 output tokens per
tier, using your existing AWS credentials. It calls STS and then Bedrock and incurs usage:

```powershell
uv run python -m app.preflight
```

BEDROCK_MODEL_SMALL/MID/LARGE override BEDROCK_MODEL_ID. A shared fallback means all
three tier slots may use the same model. The script reports only model IDs, success,
latency and usage; it does not verify reasoning quality, image input, structured tool use
or pricing. It never modifies .env or contacts OpenRouter.

Live application calls require verified positive EUR-per-million-token PRICE_<TIER>_IN/OUT
for Bedrock, and separate OPENROUTER_PRICE_<TIER>_IN/OUT for OpenRouter fallback.
Missing prices disable that provider before inference. Do not enter invented prices just
to enable a demo. The router logs returned token usage and estimated EUR for successful
and malformed responses; failed transport calls may have unreported provider-side billing.
The bounded provider retry/fallback never silently activates mocks. A session above its
mode budget uses one lower model tier; this is a downgrade policy, not a hard spend cap.

Aziz owns the legacy packs.py loader. The legacy routes use app.content.load_content()
and app.packs.public_pack() to load and project those packs.
