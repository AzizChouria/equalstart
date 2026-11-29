# EqualStart AI implementation roadmap

## ACTIVE PLAN — course-first scope selected by user, 28 November 2026

This section supersedes the pack/Max execution plan below. Earlier statuses remain as a historical implementation record, not the current product roadmap. The user selected the supplied challenge review and complete development plan: one Course Readiness Engine with Academic, Language and Accessibility Bridges.

### Goal-first readiness mentor

The learner chooses a target subject. The mentor suggests three or four prerequisite areas and explains why each matters. A learner can attach earlier course material to a prerequisite and run two distinct checks. The first samples retained knowledge. The second samples how the student applies it in the target course. The graph keeps remaining skills unassessed and identifies which sampled skills need practice. A short lesson and a fresh transfer question help the learner check progress.

Every new plan and readiness check uses AI generation. Learners can start any prerequisite check without a PDF, including subjects they have never studied, and select “I don’t know yet” to move toward practice. A target syllabus can guide planning with cited excerpts. Learners can assess several prerequisites in one plan, keep their results after reload, and open cited PDF pages from the browser that uploaded them. The generated French Pascal to German Java bridge collects separate evidence about the concept, Java notation, and German terminology. Next, gather observations from learners using PLAYTEST.md.

Mentor uploads can search up to 1,000 pages of selectable text automatically. The target and prerequisite guide multilingual search terms. Analysis receives only selected passages, with citations to original PDF pages.
New plans prepare search terms before upload, making long-PDF analysis a single model call in the normal path. Planning, analysis and readiness checks use the shared model configuration.

Draft generation specifies every required question stage and accepts a wider range of explanation lengths. An independent quiz solver checks answer keys before a new assessment is saved. Shared frontend types mirror the Ana branch. Uploads show their limits and optional status, graphs explain their states, and the learning module keeps the current step visible while lesson material remains available for review.

The study workspace opens with a free-entry course field and optional syllabus. Learners review each answer before continuing, with an explanation and a marked slide when a saved PDF supports the check. The prerequisite list and dependency graph remain available on desktop and mobile. The app follows system contrast preferences and supports browser zoom.

The mentor uses a quiz arena with animated answer tiles and a short celebration when the grader confirms a correct answer. Checkpoints animate when recorded evidence changes the skill map. The experience respects the learner’s reduced-motion preference.

The playable skill map lets learners choose which prerequisite to explore. Checkpoints animate when evidence changes their state. After practice, learners save a reflection before seeing a fresh question. The map shows checks completed and skills demonstrated as separate counts.

### Next delivery sequence

### Implementation checkpoint — approved API, first backend slice

- User confirmed shared types/contracts belong to Hamza's agent; Aziz is concurrently building frontend.
- DONE: additive course-first Pydantic models in schemas.py, TypeScript mirrors/re-exports and exact route/status documentation in CONTRACT.md. Legacy payloads preserved; AgentRole adds course_analyzer for cost reporting.
- DONE: POST /api/courses and GET /api/courses/{course_id}; bounded PyMuPDF extraction, original-slide detection, source excerpt checks, dependency validation, SQLite persistence and explicit same-document cache loading.
- DONE: local demo/java_course_excerpt.pdf created from the supplied PDF. Verified physical → original slide mapping: 1→20, 2→22, 3→23, 4→28, 5→32, 6→33. Six slides rendered and visually inspected. PDF excluded from Git; creation command/attribution in demo/README.md.
- VALIDATION: 31 backend tests passed, including diagnostic replay, both demo paths, mixed and uncertain results, and rejection of unknown source passage IDs.
- LIVE CHECK: The actual six-slide PDF returned four concepts from Nova Lite. Assignment cited original slides 22 and 23. The same PDF recovered that result from SQLite with `analysis_source: cached`. The model selects indexed passages and the backend fills exact excerpts and page numbers. The estimated cost for the successful run was under EUR 0.001. The local rates came from the [AWS Frankfurt catalog](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonBedrock/current/eu-central-1/index.json) converted using the [ECB USD reference rate](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/eurofxref-graph-usd.en.html) for 27 November 2026.
- DONE: student profile/resume, stable diagnostic questions linked to Java slide evidence, idempotent answers, French/English follow-up, evidence-based findings and dependency-ordered priorities. API tests cover terminology, concept, mixed and uncertain outcomes, restart, and foreign question IDs.
- INTEGRATION: PRs #8, #9, #10 and #12 are merged. Chrome verified the full browser journey on `main` at `b4b6695`: live upload, same-file recovery after a simulated provider outage, reload, both findings, priorities, progressive hints, live reflection feedback, fresh reassessment and saved progress.
- DONE: one Java learning module per learner, adapted to diagnostic findings, with progressive hints, saved reflection, fresh reassessment and persisted progress. The terminology path reassesses both notation and value. All 34 backend tests passed. Both paths separately passed an API smoke test using the saved live PDF analysis and live Bedrock reflection cues, including progress retrieval after restart.
- LOCAL PLAYTEST BUILD: Learn presents the editable stage and saved summaries. Progress shows saved activities alongside the assessment for each concept. Chrome verified both learner paths with cached Java analysis, including hint counts, reload, an ungradeable answer staying open, an update limited to the reassessed node, and a fresh diagnostic using the same course.
- DIAGNOSTIC EVIDENCE: Progress now shows the initial finding and the answers behind it next to the learning graph. The fresh answer is shown alongside the initial evidence after reassessment. Both Java paths passed in Chrome with saved analysis and verified evidence after reload.
- STUDIO INTEGRATION: Combined the code studio redesign with the learning and progress updates. Learn requires a module from the active learner, and pending responses from a previous run cannot restore that module.
- DEMO COVERAGE: The current saved Java analysis omits the loop concept and vocabulary terms. The Assignment paths are usable with that analysis. Verify analysis coverage for the loop and vocabulary before including them in the demo.
- NEXT: run both paths with a learner who did not build the app and record the observations in PLAYTEST.md. Then rehearse the three-minute pitch and record a backup demo.

The previous broad plan below is narrowed to one short Java PDF, 4–6 concepts,
2–3 assessed prerequisites and one full learning module. Educator summary and TTS
are optional; Max/photo work is out of the active scope.

| Order | Owner | Task | Acceptance criteria |
|---|---|---|---|
| 1 | AI/backend + Aziz for shared types | Define course-first API and adapt existing foundation; keep legacy interfaces intact | Shared course/concept/provenance, assessment/evidence, roadmap/module and progress shapes are documented. Frontend/backend agree on IDs and errors. No second repository or destructive reset. |
| 2 | AI/backend | Real PDF extraction and course analyzer | One authorized university course PDF yields page-indexed text, course topics, explicit versus inferred prerequisites, vocabulary and validated acyclic dependencies. References actually match source pages/excerpts. Scanned or unusable PDFs fail clearly rather than invent analysis. |
| 2, parallel | Aziz | Course-first frontend foundation | Keep React/Vite. Onboarding, upload, analysis and subsequent learning views use the agreed types, loading/error states and accessible navigation. Educator summary is optional. |
| 3 | AI/backend | Course-specific diagnostics and language follow-ups | Actual student answers supply evidence; follow-up in a chosen language can distinguish terminology from conceptual gaps. Uncertain/mixed outcomes remain possible. Accessibility preferences are self-reported, not inferred diagnoses. |
| 4 | AI/backend + Aziz | Dependency-aware roadmap and graph | Missing foundational concepts appear first; mastered concepts are skipped; unassessed concepts remain visibly unassessed. Duration is an estimate, not a measured outcome. |
| 5 | AI/backend + Aziz | Complete adaptive learning loop | Student attempts exercise, receives feedback/progressive hints, explains reasoning, reflects and answers a fresh reassessment. Persisted evidence updates mastery and progress; the learner can complete the full journey. |
| 6 | Aziz + backend support | Language and accessibility features | Contextual bilingual vocabulary, adjustable text/spacing/contrast, keyboard navigation, short structured sections and browser TTS where supported. No medical disclosure required. |
| 7 | AI/backend + Aziz | Educator/charity dashboard | Aggregate real assessment and learning events; label synthetic data. Show common gaps, improvement and requests for human help without exposing personal transcripts publicly. |
| 8 | Both | Real course demo and testing | One end-to-end live journey plus academic-gap, terminology-gap and accessibility-preference scenarios; report observed outcomes and failures. Verify challenge rules/charity eligibility separately before public compliance claims. |

### Reuse and materials
- Reuse FastAPI, SQLite, provider routing, structured-output validation and cost logging. Existing nine tests cover legacy foundations/demo diagnosis, not the new course-first product.
- Preserve legacy packs, attempt endpoints and Max contracts; Max/photo functionality is optional and receives no further priority now.
- Needed for meaningful validation: one real programming syllabus and lecture PDF the team may use, the teaching language and desired support language. A short text-based PDF is sufficient to start; a handwritten sheet is no longer the main required material.
- Existing AWS/OpenRouter access is already available. Paid application inference still requires verified EUR-rate configuration. Do not repeat repository creation or credential onboarding just because the supplied plan assumed a fresh start.
- The supplied four-person team and 20-hour schedule were assumptions; retain the actual two-person team and re-estimate from a tested course-analysis milestone.

---

## Historical pack/Max implementation record (superseded product scope)

Inspection baseline: 28 November 2026. The user subsequently authorized implementation and confirmed the AI-backend track under Aziz's M1 split. PDF scope and frozen-contract amendments remain undecided. Estimates below are engineering estimates for two developers, not delivery guarantees.

## Current execution status — 28 November 2026

Working branch: codex/backend-foundation. The baseline section below records the original inspection, not current implementation status.

Confirmed ownership supersedes the provisional allocation below:
- Aziz: frontend endpoint mock JSON, packs.py, checker.py and all 34 challenge tests, Vite client/scaffold and Upload/Diagnosis/Challenge screens.
- Current developer (AI backend): Bedrock checks, llm.py, agents/reader.py, agents/diagnostician.py, db.py cost logging, main.py session/attempt routes and live-photo integration.

| Assigned M1 task | Status and evidence | Remaining acceptance |
|---|---|---|
| Bedrock checks | Live STS succeeded; three Converse calls returned READY through small/mid/large slots. All resolve via existing BEDROCK_MODEL_ID to eu.amazon.nova-lite-v1:0. Latencies: 1124/362/308 ms; each 8 input + 3 output tokens. Repeat with `cd backend; uv run python -m app.preflight`. | Distinct tier capability/forced tool-use and vision checks are not established by a text ping. EUR pricing remains unverified; no prices or credential values were changed. |
| Backend foundation | Added locked Python manifest, health/modes/public packs, SQLite session creation/resume, event creation and reusable phase guard. `cd backend; uv run pytest -q`: 3 passed. Tests cover both mode entries, persisted resume in a new app, answer stripping, invalid IDs/references, phase mismatch and bounded transport. | This is not a complete learning loop. Only initial-session resume exists. No phase mutation endpoints yet. |
| llm.py router + cost | Implemented mock/Bedrock/OpenRouter router, Pydantic validation with one retry, fallback, tier downgrade, per-call SQLite usage/status/cost logs and GET /api/cost. Bedrock forced tool use passed a live capability check (427 input / 17 output tokens); this preflight reports usage only, not estimated EUR. | Configure verified EUR rates before paid application inference. Live OpenRouter fallback and production diagnosis quality remain unverified; provider transport/fallback tested with stubs. |
| Reader + Diagnostician | Implemented bounded transcription schema, pack-constrained node/misconception schemas, evidence checks and code-based shortest backtrack paths. All three campus and both charity fixtures pass through the API in explicit mock mode. | Live diagnosis quality across demo sheets and real handwriting not yet verified. Mock fixtures are exact-match only and visibly marked; arbitrary work fails explicitly in mock mode. |
| /attempt + photo integration | Implemented multipart typed/demo/photo endpoint, JPG/PNG validation, 1600px and 4MiB bounds, phase guards, persisted confirm state/events and code-only generated-answer guard. Photo plumbing tested with stubbed provider. | NEXT: verified live inference prices, actual handwritten-photo test, and integration with Aziz's frontend. GET session resumes phase/graph, but frozen schema still lacks diagnosis payload on reload. |

The packs.py draft loads and validates both packs/modes and strips public data, but belongs to Aziz's track; coordinate handoff. checker.py and frontend were deliberately left to Aziz after ownership confirmation. Existing frozen files and .env remain unchanged. The expanded suite covers demo journeys, paid-call retry accounting, fallback, missing-price refusal, budget downgrade, fabricated evidence rejection, photo plumbing and upload limits. The environment's current Starlette TestClient emits an httpx deprecation warning.

Validation: `cd backend; uv run pytest -q` — **9 passed**, with one Starlette/httpx deprecation warning. No network is used by this suite. Separately, the live Bedrock forced-tool capability check passed; full live diagnoses have not yet been evaluated.

Known limits: the code-only answer guard cannot detect every paraphrased leak. Failed transport calls without returned usage are logged with provider_error and zero observed tokens; provider-side billing may still occur, so this ledger is not an invoice. Cost estimates depend on operator-verified EUR prices. Tier downgrade limits per-call model selection, not a hard spending cap. No live OpenRouter diagnosis, frontend integration or full challenge/Max learning loop is claimed.

## Observed baseline
- main tracks origin/main at e8fc77a; one visible initial commit and no other local/cached remote branches. Remote state was not fetched.
- Existing work: CONTRACT.md, CLAUDE.md, mirrored schema declarations, two packs and two mode configurations.
- Missing: backend routes, runtime/lock manifests, database, state machine, providers, agents, tests, frontend app, API client, screens, build/deployment configuration.
- .gitignore already has an unrelated local modification; .env is ignored, untracked and absent from visible local history. No provider invocation was performed.

## Decision gate (both developers, before coding)
Confirm pack/Max MVP versus PDF-first readiness MVP, frontend choice, ownership, API amendments and evidence policy. Prefer the existing pack/Max vertical slice as the shortest starting point; it does not satisfy all master-context P0 requirements. If PDF ingestion is mandatory for judging, make it a separate explicitly approved milestone rather than claim packs implement it.

## Ordered delivery
| Priority / estimate | Owner | Depends on | Deliverable and acceptance criteria |
|---|---|---|---|
| P0 / 30–60 min | Both | Scope gate | Agree API decision register; establish feature branches, manifests, repeatable run commands, safe config. Frozen files stay consistent. |
| P0 / 1–2 h | Engine | Foundation | FastAPI health/modes/public packs, pack validation, SQLite session/event storage, phase guards, answer checker. Tests cover every pack format, invalid IDs, malformed answers, answer stripping, restart/resume and 409 errors. |
| P0 / 1–2 h, parallel | Experience | Foundation + existing contract | Vite app, typed client, accessible navigation, graph/answer inputs, upload/demo entry and phase screens using explicitly labeled mocks. Loading/retry/error states and reload recovery demonstrated. |
| P0 / 2–3 h | Engine | Persistence/checker | Deterministic full mock loop through confirmation, two root challenges, Max, examiner, independent original retry and proof; second failed exam escalates. No duplicate transitions on retry. Test both modes, disagreements and provider failure. |
| P0 / 1–2 h | Both | Mock loop + UI | Real frontend/backend integration, graph backtracking and stored progress. Complete a session, reload mid-session, restart backend and resume. No hidden mock fallback. |
| P0 / 2–3 h | Engine | Working loop | Central provider router with configurable verified models, validated diagnosis/Max/examiner, evidence quote verification, timeout/retry/cost logs, output guard. Explicitly test Bedrock and OpenRouter; log zero cost in mock mode. Model capabilities and prices must be verified during implementation. |
| P0 / 1–2 h | Both | Live loop + agreed amendments | Language follow-up, reflection and fresh reassessment, evidence-based progress. Show a terminology case and conceptual case with follow-up evidence; no invented percentages. Update contract together only after agreement. |
| P1 / 1–2 h | Experience + Engine support | Recorded events | Aggregated insights with visible synthetic labels, adjustable text/contrast, keyboard journey, vocabulary and optional TTS. Never show fabricated measured impact. |
| P1 / 1–2 h | Both | Stable integrated MVP | Run three campus and two charity demo attempts twice, test with real volunteers where available, fix failures and record backup demo. Report sample size and limitations. |
| Optional / 1–2 h | Experience | Explicit deployment approval + stable build | One EC2/Nginx deployment if authorized and permitted; HTTPS/config/secret exposure checks and working demo URL. Local demo remains available. |

These tasks total roughly 10–18 hours of elapsed work with partial parallelism and integration overhead. Existing milestone clock times in CLAUDE.md are historical targets, not evidence of completion. Re-estimate after the first integrated loop.

## PDF/readiness extension (conditional scope, not silently deferred)
If approved as essential, reserve a further estimated 4–8+ hours, reducing other scope:
1. Engine: bounded PDF upload, page-wise extraction, source excerpts, explicit versus inferred prerequisites, validated dependency graph. Dependency: approved course API and parser choice. Accept a real text PDF; clearly reject scanned/unextractable material unless OCR is separately implemented.
2. Experience: course upload/status/analysis and provenance UI. Dependency: course API. Show pages and inferred labels; handle provider failure without fabricated analysis.
3. Engine: evidence-backed diagnostic follow-ups, language versus concept classification, dependency-aware roadmap and independent reassessment. Dependency: new schemas and event model. Accept a full journey on uploaded course material with persisted initial/current results.
4. Both: end-to-end real PDF test, accessible progress dashboard and aggregate insight verification. A curated pack demo cannot pass this acceptance criterion.

## Cut and risk policy
Prioritize one tested vertical slice over parallel unfinished features. Optional organization styling, deployment and additional models can be reduced. Do not cut reflection, independent verification, persistence, honest mock labels or error handling. Never market an unimplemented master-context capability as complete.

## Suggested ownership (pending confirmation)
- Developer 1 / Engine: backend, SQLite, state/checker, providers, diagnosis and evidence logic, API tests; coordinate whether this is the teammate or the current developer.
- Developer 2 / Experience (Aziz in CLAUDE.md): frontend, graph, accessibility, UI integration, pack review, demonstration/pitch and deployment if authorized.
- Both: approve contract, review assessment/content validity, integrate early and test the complete loop. These assignments are proposals, not assumed authorization to overwrite work.
