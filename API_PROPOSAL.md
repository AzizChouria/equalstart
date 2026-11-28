# API collaboration proposal — awaiting agreement

UPDATE: The user approved the course-first API and review corrections and assigned
shared contract ownership to Hamza's agent. The course-first section in CONTRACT.md
and schemas.py/course-types.ts now supersedes course proposals in this file. Preserve
this document as historical rationale; do not implement conflicting older shapes.

> Scope update, 28 November 2026: the user selected the PDF/course-first Course Readiness Engine. The course endpoints below are now the main collaboration target, rather than a stretch extension. Existing pack/Max routes remain legacy-compatible. Exact course payloads still need definition with Aziz before dependent implementation; this document does not itself change frozen schema files.

CONTRACT.md remains the frozen v1 endpoint contract. backend/app/schemas.py and frontend/src/api/types.ts mirror it. Reuse its /api routes, payloads, phase machine and answer formats; do not create a parallel API for the same loop.

## Compatible implementation choices
- Backend owns phase, graph state, validation, scores, answer checking and costs; frontend renders server state and sends student actions.
- JSON responses use the declared models; /attempt uses multipart with exactly one of image, text, demo_attempt_id. Accept JPG/PNG only, validate server-side and bound uploads as well as client resizing.
- Unknown resources return 404 not_found; wrong phase returns 409 invalid_phase; malformed answer returns 422 bad_answer_format; unavailable providers return a recoverable 503 llm_unavailable. Align FastAPI validation errors with ErrorResponse.
- Never serve packs/ directly as static assets. PublicPack excludes challenges, answers, misconception signatures and demo answer metadata. Construct Challenge DTOs explicitly.
- Store event and mastery updates atomically with phase transitions. Reject stale challenge IDs. Serialize session mutation and define retry handling before paid inference is retried.
- Use explicit mock configuration and visibly label demonstrations. API health provider is configuration/availability information, not proof of successful live inference.

## Changes requiring joint approval before dependent work
| Gap in frozen contract | Proposed amendment / decision |
|---|---|
| Reload loses diagnosis, current challenge, Max transcript and proof | Extend SessionResponse with a discriminated current-step snapshot and the persisted artifacts needed by that phase. Mirror all shapes and test resume in each phase. |
| Demo IDs are absent from PublicPack | Decide a safe demo-catalog response containing IDs/titles only, or a separately documented static selector. Never expose raw packs. |
| No explicit language-gap evidence or follow-up API | Add diagnostic follow-up request/response: question, language, response, classification (conceptual/terminology/mixed/uncertain), evidence and uncertainty. Require multiple observations. |
| Reflection/fresh reassessment not explicit | Add a reflection action before examination and a separate fresh verification challenge with stored ID and answer key on server. Original retry alone can repeat an already known answer. |
| Graph rules overstate mastery | Agree whether path nodes indicate completion or verified mastery. Solving the original task is evidence for that task; distinguish inferred from directly assessed node progress. |
| Readiness percentages/history absent | Add evidence summary/history with denominator, assessed/unassessed counts and timestamp. Define rubric before introducing a numeric percentage; avoid treating unknown as a measured failure. |
| Escalation privacy | Keep briefs local to authorized tutor UI; no automatic external messaging. Aggregate educator data and set a minimum cohort size before public reporting. |
| Leak metric overclaim | Show leaks_blocked as blocked outputs, not proof that answers given away equals zero. Review all outgoing generated text. |
| Model configuration mismatch | Support current single BEDROCK_MODEL_ID/OPENROUTER_MODEL as defaults for tiers, with explicit overrides; resolve profile hackatum versus example equalstart. Keep all credentials server-side. |

## Conditional PDF/course API (new scope)
Only implement after approving PDF-first scope and synchronizing the three frozen contract sources. Suggested resources:
- POST /api/courses (multipart document): course_id, analysis_status; bound file size/page count; return a recoverable extraction error when no text exists.
- GET /api/courses/{id}: title, topics, learning objectives, concepts, edges; each prerequisite has explicit/inferred origin and source page/excerpt where supported. Analysis uncertainty is visible.
- Add optional course_id to session creation; preserve existing mode/pack sessions for reliable curated demos. Define course-generated challenge validation and provenance before use.
- GET /api/sessions/{id}/report and /roadmap: evidence-backed readiness, language gaps, strengths, dependency-ordered modules and estimated effort clearly labeled as estimated.
- GET /api/sessions/{id}/progress: persisted baseline/current evidence and events; fresh reassessment updates mastery atomically.

Prefer synchronous bounded analysis for the first small PDF if latency is acceptable; add a background status flow only when measured latency warrants it. No queue, vector store or distributed orchestration is needed for this scope.

## Integration definition of done
Both developers approve exact payloads first. Exercise the same request fixtures against Pydantic and the typed frontend client. Validate answer stripping, wrong-phase errors, timeouts, repeated submissions, reload and database restart. Frontend mock mode must never be confused with the real backend. This file proposes changes; it does not unfreeze existing contracts.
