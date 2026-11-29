# EqualStart — API contract (frozen Sat 12:30)

## Course-first API — additions approved 28 November 2026

The user approved the course-first route structure and review corrections. The original
pack/Max shapes below remain compatible; `course_analyzer` is an additive AgentRole.
Canonical course models are in backend/app/schemas.py; course_schemas.py re-exports
them. TypeScript mirrors are in frontend/src/api/course-types.ts, re-exported by types.ts.

### Implemented now

| Method | Path | Request | Response |
|---|---|---|---|
| POST | /api/courses | multipart file named `pdf`; optional query `use_cached=false` | CourseResponse |
| GET | /api/courses/{course_id} | — | CourseResponse |
| POST | /api/courses/{course_id}/marked-slide?page=… | multipart file named `pdf` and field `excerpt` | `image/png` |

Uploads are synchronous and bounded to 8 MiB, 20 pages and 40000 extracted characters.
Mentor uploads pass `target` and `prerequisite` query parameters, with an optional
`reason` and repeated `search_term` values generated when the mentor made the plan.
This entry point accepts selectable-text PDFs up to 1,000 pages and 50 MiB.
For long documents, the server chooses up to 24 relevant passages. `page_count`
reports the full PDF length and `analyzed_pages` lists the original PDF pages sent
for analysis. Same-file recovery for a long document requires the same target and
prerequisite. A PDF with usable text and no matching passages returns 422
`pdf_no_relevant_text`.
Use the six-slide excerpt for the demo. pdf_page is a one-based physical page index;
source_slide is the detected standalone printed footer number or null. Excerpts are
selected by the model from indexed extracted passages. The server resolves the IDs
to original excerpt text and validates against the physical page. Unrecognized
footer numbers remain null, never guessed. Course concepts distinguish role=taught/
prerequisite from origin=explicit/inferred. Explicit concepts require evidence.
Dependencies point prerequisite → dependent and must be acyclic.

Course concept labels and vocabulary use `CourseTerm` with required `de` and `en`
and optional, nullable `fr`. Clients should handle absent or null French translations
in previously saved analyses. Legacy pack vocabulary still uses `Term`.

CourseResponse adds course_id, document_sha256, page_count, analyzed_at (UTC ISO),
analysis_source (live/mock/cached) and session_cost_eur. No production course mock
is installed; mock mode fails explicitly rather than fabricating PDF analysis.
The API never silently returns saved results after provider failure. The frontend can
offer `POST /api/courses?use_cached=true` with the same PDF; only a byte-identical
SHA-256 match is eligible and analysis_source is then cached. Course IDs/results are
persisted across backend restarts. Cached cost is the original analysis cost, not a new charge.

`marked-slide` renders one page of the student's PDF with a saved citation highlighted. PDFs are not
stored, so the client sends the file again, up to 50 MiB. `page` is the one-based physical page, and
`page` and `excerpt` must match a saved citation exactly. The PNG is sent with `Cache-Control: private,
no-store`. Errors: 404 `not_found` (unknown course) or `source_not_found` (not a saved citation),
413 `pdf_too_large`, 422 `pdf_invalid`, `source_mismatch` (a different PDF) or `source_unmarked`
(the passage cannot be found on the page).

Errors use `{error, message}`: 413 pdf_too_large; 422 pdf_invalid/pdf_no_text/
pdf_encrypted; 503 llm_unavailable; 404 not_found. Invalid model output is retried
once per provider before a recoverable llm_unavailable response; it is never persisted.

### Student records, diagnosis and priorities

| Method | Path | Request model | Response model |
|---|---|---|---|
| POST | /api/students | CreateStudent | StudentResponse |
| GET | /api/students/{sid} | — | StudentResponse |
| POST | /api/students/{sid}/diagnostic/next | — | NextQuestionResponse |
| POST | /api/students/{sid}/diagnostic/answer | CourseSubmission | DiagnosticResult |
| GET | /api/students/{sid}/priorities | — | PrioritiesResponse |

These routes are implemented for the Java excerpt. Server-reviewed questions are linked to
the analysis concept IDs using their labels and original slide evidence. Assignment is
required. Branching and loops are included when matched. For an unsupported analysis,
diagnostic/next returns 422 diagnostic_unavailable. The two supported follow-up languages
are French when selected and English otherwise.

Student creation returns the first public question for a supported course. diagnostic/next
returns the same persisted unanswered question as student resume. After the final answer it
returns `{"question": null}` and the student phase is learning. A submission ID replay with
the same payload returns its original result. Reuse with a different payload returns 409
submission_conflict. A stale or foreign question returns 409 invalid_question and a completed
diagnostic returns 409 invalid_phase for new submissions. correct may be null for an
ungradeable answer. The server keeps answers private and stores reasoning if provided.

Terminology and concept findings cite recorded responses. An assignment finding is deferred
until the required follow-up is complete. Priorities include assessed needs in dependency
order. builds_on lists demonstrated direct prerequisites. Unassessed concepts remain on the graph.

### Learning, reflection, reassessment and progress

| Method | Path | Request model | Response model |
|---|---|---|---|
| POST | /api/students/{sid}/module | CreateModule | ModuleResponse |
| GET | /api/modules/{mid} | — | ModuleResponse |
| POST | /api/modules/{mid}/attempt | CourseSubmission | ModuleAttemptResult |
| POST | /api/modules/{mid}/reflection | ReflectionRequest | ReflectionResult |
| POST | /api/modules/{mid}/reassess | CourseSubmission | ReassessmentResult |
| GET | /api/students/{sid}/progress | — | ProgressResponse |

Each student can create one module after finishing a diagnostic, for a supported concept
in their priorities. The Java activities use reviewed exercises and may provide a
terminology bridge or tracing practice based on diagnostic evidence. The module phases
are practice → reflect → reassess → done. A correct practice answer or three graded
incorrect attempts advances to reflect; each incorrect attempt gives a different hint.
An ungradeable response uses no hint. A nonempty reflection opens a fresh question.
Replaying the same reflection returns that question. A gradeable reassessment completes
the module and updates the concept state. An ungradeable answer leaves reassessment open.
`ProgressResponse.initial_findings` lists the diagnostic findings supported by
`initial_evidence`, or is empty when no finding is supported. Each finding uses
the same `GapFinding` model as the diagnostic answer route, with references to
the recorded responses. The finding describes the initial diagnostic after reassessment too.
For courses analyzed live, a validated provider cue may tailor the reflection acknowledgment.
When the provider is unavailable, the API acknowledges that the text was saved and still
opens the reassessment. The cue cannot change grading or emit a generated answer.

Module operations deduplicate submission IDs within a module, including across actions;
conflicting reuse returns 409 submission_conflict. Inactive questions and phases return
409 invalid_question and 409 invalid_phase respectively. Correct answers are server-side.
Progress returns recorded response IDs and timestamps. The reflection record has
`module_id`, `concept_id`, `text`, and `recorded_at`.

### Goal-first mentor

| Method | Path | Request model | Response |
|---|---|---|---|
| POST | /api/mentor | MentorGoal | MentorRun |
| GET | /api/mentor/{id} | — | MentorRun |
| POST | /api/mentor/{id}/material | MentorMaterial | MentorRun |
| POST | /api/mentor/{id}/check | MentorCheckRequest | MentorRun |
| POST | /api/mentor/{id}/select | MentorCheckRequest | MentorRun |
| POST | /api/mentor/{id}/answer | MentorAnswer | MentorRun |
| POST | /api/mentor/{id}/next?question_id=… | — | MentorRun |
| GET | /api/mentor/{id}/feedback?assessment_id=… | — | MentorFeedback |
| POST | /api/mentor/{id}/reflection | MentorReflection | MentorReflection |

The configured provider suggests three to four prerequisites for every new plan and
generates every new goal-first check. Call `check` for any prerequisite with or
without a prior course PDF. Without a PDF, the check uses the prerequisite, target,
and any relevant target syllabus excerpt. Its prior-course evidence is null.
Planning also generates multilingual search terms per prerequisite for long-PDF retrieval.
Planning and long-PDF analysis use the shared model tiers in `backend/app/model_config.py`.
The shared cost response recognizes the Ana and quiz roles `ana_chat`, `quiz_solver`,
`prescription` and `diagnosis_summary`. The frontend mirrors the Ana orchestrator's
`AnaRequest`, `AnaResponse` and UI actions in `frontend/src/api/types.ts`.
Saved plans retain their original prerequisite lists. Pass an existing course ID
to attach an analyzed PDF by prerequisite index. A material-based check uses an evidenced taught
concept tied to a concrete task in the target course. The foundation question samples the same
skill that the transfer question later applies. The API returns the course excerpt and
`target_connection` after both initial answers. The API returns the current
question with choices. Answer keys remain server-side. Learners see results after both checks,
followed by practice and a fresh transfer question when either initial check needs practice.
For new AI checks, an independent solver receives each question and its choices without the
draft key. Haiku answers first. If it does not agree with every key, Sonnet breaks the tie. If neither
agrees, the mentor writes a new draft, up to three drafts in total. A new draft for the French Pascal
bridge keeps its code-tracing questions; other new drafts avoid calculations. If no draft
passes verification, creation returns a retryable 503 `mentor_unavailable` before saving.
One check per prerequisite can be saved in each plan. `select` resumes a saved
check by prerequisite index. `progress` reports every prerequisite's sampled status, next
action, and source evidence. When there is more than one check, send `assessment_id`
with each answer. Identical retries return the current record. Stale or mismatched
submissions return 409. Send `choice: null` when the learner doesn't know yet.
It is recorded as a skill to practise. Java learners can opt into the generated French Pascal bridge
with `background=fr_pascal` to collect separate notation and terminology evidence.
Started checks keep their questions and answer keys. `next` can change which remaining question
comes first, but never practice or the fresh question. It returns 409 `invalid_question` for a
question that is not waiting. `check` takes an optional `language` query parameter (`en`, `fr`, `de`
or `ar`). Without it, checks are in English, and the bridge is in French.

**Verified once, then reused.** A check that passed the solver is stored in `verified_checks` under its
prerequisite, background, target and language. A later session with the same four values gets its own
copy, with a new `assessment_id` and no answers. There is no model call, and the check is not verified
again. The saved run records the original verification time as `reused_from`. This is not in the API
response. A check that uses a PDF or a syllabus excerpt is never stored or reused. Sessions with the
same values share every question, so a student who starts over can see the same fresh question again.
Run `uv run python scripts/prewarm.py` from `backend/` to store the Path A check before a demo. Add
`--refresh` to replace it.

`feedback` returns `correct`, the submitted answer, the right answer and the solver's explanation, but
only for questions that have been answered. It never includes a waiting question. Clients should wait
until the check is over before showing it. `correct` and `submitted_answer` are null after "I don't know
yet". `explanation` is null for checks saved before explanations were stored. The response also
has `course_id`, `source` (the cited passage, once there is an answer) and `reflection`.
Unknown checks return 404 `not_found`.

`reflection` takes `{ assessment_id, text }` (1 to 500 characters). It is open only for the active check,
after practice and before the fresh question. It is optional, not graded and saved once. Sending the
same text again returns it, and anything else out of order returns 409 `invalid_phase`.

Pass an analyzed `syllabus_course_id` when starting a plan to ground recommendations in
the target syllabus. The server resolves model-selected references to verified PDF excerpts;
`syllabus_evidence` is keyed by prerequisite index. Prior material stays separate and
supplies a source when included in the check. Provider failure returns 503 `mentor_unavailable`.
Plans, material references and answers are persisted in SQLite.

### Ana chat orchestrator and study-plan prescription

| Method | Path | Request model | Response model |
|---|---|---|---|
| POST | /api/chat | AnaRequest | AnaTurn |
| GET | /api/chat/{session_id} | — | AnaSessionView |

A new `POST /api/chat` request may specify `studio_run_id` instead of a message or event. The referenced Studio run must have completed every prerequisite check and have at least one subject marked `needs_practice`. Ana asks one optional reasoning question per such subject and builds a study plan for those subjects. Each review item includes the original `skill_checked` alongside the practice step and self-check. Imported grades and completed checks remain authoritative. Retry the opening request with the same `submission_id`.

Studio review can first emit `ask_open_question` with `kind="study_languages"`. The `study_languages` chip sends the previous language and the next course language as two newline-separated values, or the learner can skip. German vocabulary suggestions are anchored to the checked skill and do not change the diagnosis. The plan turn includes a concise chat summary.

Ana is a deterministic 10-stage state machine in `backend/app/ana.py` that orchestrates the existing mentor, course, student, diagnostic, and learning endpoints in-process over ASGI (`httpx.ASGITransport`):

```text
intake_goal → show_prerequisites → intake_background → request_material → check
  → language_followup → diagnosis → prescription → first_dose → done
```

Code decides every state transition, which worker route to call, and which facts exist about the student. The `ana_chat` model (`mid` tier in `backend/app/model_config.py`) only:
1. Turns free-text replies during the four intake stages (`intake_goal`, `show_prerequisites`, `intake_background`, `request_material`) into a validated `AnaIntent` (`set_goal`, `give_background`, `continue`, `skip`, `change_goal`, `unclear`). Chips and structured events bypass the model completely.
2. Phrases Ana's short reply (`AnaText`, validated by `check_text` to at most 3 sentences and at most 1 `?`) from the stage's deterministic draft template (`draft_text`) and stored `facts`. Check messages are written by code.
3. Between check questions, writes a working hypothesis and may pick which remaining question comes next. Code drops any text that could give away a result or an answer, and ignores a question that is not waiting. A slow or failed call (`ANA_THINK_TIMEOUT_S`, 8 s) keeps the default order.
4. Reads the student's answer to one optional open question per check. The reading is never graded and never changes a grade or finding.

The diagnosis text (`diagnosis_summary`) and the study plan (`prescription`) are separate `large`-tier roles, described below. Chips, check messages and fallback texts follow `explanation_language` in English, French and German.

Ana never generates quiz questions or grades answers. When Ana emits a `show_question` action, the client posts the student's answer directly to the worker route named in `payload.answer.path` (`/api/mentor/{id}/answer` or `/api/students/{sid}/diagnostic/answer`), where deterministic code grades it; the client then sends `event: { type: "answer_graded", question_id }` to `POST /api/chat`, and Ana reads the graded outcome from SQLite. During `check` and `language_followup`, Ana only acknowledges that the answer was saved and never reveals whether it was right or wrong.

#### Stage behavior

1. **`intake_goal`**: Opening a session (`POST /api/chat` with `session_id: null` and no message/event) creates `"ana_" + uuid4().hex` in `intake_goal`. Learners type their goal.
2. **`show_prerequisites`**: Setting a goal (`chip="goal"` or `intent="set_goal"`) calls `POST /api/mentor` and emits `show_prerequisites` plus `"Looks right"` (`continue`) and `"Change subject"` (`change_goal`) chips. The goal event can carry an analyzed target syllabus as `course_id`. Ana forwards that ID as `syllabus_course_id`.
3. **`intake_background`**: Ana asks for spoken languages, explanation language (`"de" | "en" | "fr" | "ar"`), then confidence (one card submitted via `chip="confidence_all"` with value such as `"p0:1,p1:4,p2:4"`). Learners can volunteer programming experience in the same text reply. For Java learners who report Pascal and French, `maybe_bridge()` adds `background="fr_pascal"` to the plan, rebuilding it with the same syllabus if Programming fundamentals was absent.
4. **`request_material`**: Emits a single `request_upload` card listing all open prerequisite slots (`slots: UploadSlot[]`) alongside a `"Skip all"` chip (`chip="skip_all"`). Submitting uploaded PDFs sends `chip="materials"` with value `"p0:<course_id>,p2:<course_id>"` (or a single `pdf_uploaded` event), which verifies each course via `GET /api/courses/{course_id}` and attaches it via `POST /api/mentor/{mentor_id}/material`.
5. **`check`**: Queues up to `CHECKS_PER_SESSION = 2` prerequisites (`check_queue`), ordered by attached PDF first and lowest self-rated confidence next. For each queued prerequisite, calls `POST /api/mentor/{mentor_id}/check?language=…` and emits `show_question` (`source="mentor"`). During `check` and `language_followup`, `ask_check_question()` stops as soon as `question["id"] in ("practice", "reassessment")` (`DOSE_QUESTIONS`), holding those two questions back for `first_dose`. If a check fails to build (`502 provider_error` from `503 mentor_unavailable`), Ana notes which subject was skipped and moves to the next queued prerequisite.
   - After each graded answer, emits `update_notes` (`{ notes: AnaNotes | null, open_readings: OpenReading[] }`). If Ana picked another waiting question, calls `POST /api/mentor/{mentor_id}/next` first.
   - After the last diagnostic question, emits `ask_open_question` (`OpenQuestion`) and a skip chip. The answer is sent as `chip="open_answer"` or as a message, and `chip="skip_open"` skips it. A quote is kept only if it is in the student's own text. `effect` (`"supports" | "softens" | null`) stays null until all checks are over.
6. **`language_followup`**: Entered automatically when:
   - The active mentor question's `id` is in `LANGUAGE_PROBES` (`"notation"` or `"terminology"` in the 6-stage `fr_pascal` bridge), or
   - A non-bridge check finishes with a missed German (`language == "de"`) question and an attached `course_id` supports the course-first Java diagnostic (`POST /api/students` → `POST /api/students/{sid}/diagnostic/next`), which asks `show_question` (`source="diagnostic"`).
7. **`diagnosis`**:
   - Emits `update_graph` with `graph: RichGraph` (including `bring: { prior_languages, spoken_languages }` and per-node `gap`, `detail`, `answers_right`, `answers_total`, `evidence` with `correct_choice` stripped, `pdf_refs`, `history`, and `rating_differs` when `confidence >= 4` on a gap or `confidence <= 2` on `demonstrated`) and, when supported by graded answers, `show_finding` (`gap_type: "terminology" | "concept" | "mixed"`, with `detail: ["notation"]` when the symbol differed rather than the German word).
   - Code decides the finding first. `diagnosis_summary` then explains it once: `large` → one retry on `large` after invalid output → `mid`, each call up to `DIAGNOSIS_TIMEOUT_S` (20 s), with a `0.04` EUR cap per session. Every point must cite a graded answer, and code adds the student's stored answer. If the text contradicts the grading, it is dropped and no other model is asked. The finding stays, and Ana says she is not sure yet. If no model is available, Ana sends the usual short message. This step is skipped when a course-first `student_id` is active.
   - Starts writing the study plan in the background (`PLAN_POOL` → `ana_plans` table in SQLite; `board.plan_ready` reports whether the background job has finished).
   - Selecting `"I don't know yet"` (`choice: null`) is recorded as `"not_sure"` and is never treated as evidence of a conceptual or terminology gap. Course-first diagnostic findings require at least two recorded responses for the concept.
8. **`prescription`**: Awaits the background `prescribe()` job (or reads the saved plan from `ana_plans`), which runs once per session (`role="prescription"`, `large` tier on OpenRouter, max 2000 tokens, `PRESCRIPTION_TIMEOUT_S=30`, `PRESCRIPTION_TOTAL_S=75`, hard role budget cap `0.06` EUR checked via `worst_case_eur`). Code validates the returned `Plan` (`check_plan`: sequential `order` `1..N`, known/unique `concept_id`s, all prerequisites with findings included, topological `builds_on` referencing only earlier items) and post-processes it (`to_roadmap` and `bridge_for`: overwrites `goal` and `label`s from stored state; keeps `term_bridge` pairs only when `explanation_language != "de"`, findings include `"terminology"` or `"notation"`, both sides are shortened to ≤3 words via `short_term()` using `gloss` headword if needed, `de` appears as a whole word in the check's question `prompt` or `correct_choice`, and `explanation` appears there or in the check's `lesson`). Fallback order:
   - `large` (Sonnet on OpenRouter) → on `InvalidOutput`, 1 retry on `large` with `previous_error` feedback → `mid` (Haiku on Bedrock) → deterministic code-sorted plan (`plan_from_checks`, `source="default"`, `source_label="Default order"`).
   - If a course-first diagnostic `student_id` is active, `make_roadmap()` uses `diagnostics.priorities(course, student)` directly (`source="default"`, `source_label="Default order"`).
   - Emits `show_prescription` with `roadmap: RichRoadmap`. When plan item 1 has its `practice` and `reassessment` questions waiting (`dose_index(state) is not None`) or a course `student_id` is active, emits a `"Start step 1"` (`continue`) chip; otherwise omits the chip and explains why there is no lesson (`no_lesson_because: "demonstrated" | "not_checked"`).
9. **`first_dose`**:
   - **Mentor check path (`dose_index(state) is not None`)**: Calls `POST /api/mentor/{mentor_id}/select` for plan item 1's prerequisite index and emits `show_question` (`phase="practice"`) carrying `lesson: { topic, text_md, term_bridge }` plus the `practice` question. After `practice` is graded (`POST /api/mentor/{mentor_id}/answer` → `event: { type: "answer_graded", question_id: "practice" }`), Ana reports the practice result and emits `show_question` (`phase="reassessment"`) without `lesson` (the unaided fresh question, which was written and blind-verified by `quiz_solver` when the check was built). After `reassessment` is graded, Ana transitions to `done` and emits `update_graph`: if `reassessment` was answered right (`dose_passed=True`), the prerequisite node moves to `"demonstrated"` with `history: { was, detail }` and Ana quotes `dose_answer`; if wrong or `"I don't know yet"` (`dose_passed=False`), the node remains `"needs_practice"` with `history: None` and Ana gives the next step honestly.
   - **Course-first module path (`state["student_id"]`)**: When a course-first `student_id` is active and the first priority is a course concept (not `p0..p3`), calls `POST /api/students/{sid}/module` and emits `start_module` (`{ module_id, concept }`). Subsequent `answer_graded` events check `GET /api/modules/{module_id}` until `module.phase == "done"`.
10. **`done`**: Terminal stage (`finished=True`).

#### Idempotency, 504 checkpointing, and template fallback

- **Idempotency (`submission_id` + `payload_hash`)**: Every `POST /api/chat` request requires a UUID `submission_id`. The server hashes `{"session_id", "message", "event"}` with SHA-256 and stores `(submission_id, session_id, payload_hash, response)` in `ana_requests`. Replaying the same `submission_id` with an identical payload returns the stored response without re-running the turn. Reusing a `submission_id` with a different payload returns `409 submission_conflict`.
- **504 checkpointing (`state["pending"]`)**: Each turn runs inside a per-session `asyncio.Lock`. After stage transitions and worker calls complete, the server saves `state["pending"] = { submission_id, payload_hash, facts, ui, user_text }` and registers `submission_id` in `ana_requests` with `response = NULL` *before* calling `write_message()`. Model calls in `ana.py` are bounded by `ANA_LLM_TIMEOUT_S` (20 s). If `write_message()` times out (`504 provider_timeout`), retrying with the **same `submission_id`** resumes from `state["pending"]` at the message-generation step instead of invoking workers twice. Sending a *different* `submission_id` while `state["pending"]` is set returns `409 invalid_phase`.
- **Template fallback on model outage**: When `ana_chat` raises `LLMUnavailable` during `parse_intent()` or `write_message()`, the turn does not fail. It re-renders the current stage's `ui_actions`, uses the deterministic stage template from `draft_text(state, facts)`, and prefixes Ana's message with `"I'm having trouble reaching my model, here's what I can still do."` All chips, cards, uploads, and code-graded questions continue to work.
- **Session & board restoration (`GET /api/chat/{session_id}`)**: Returns `AnaSessionView` (`AnaTurn` plus `board`), which contains the full conversation `history` in `messages`, the current `stage`, the latest pending `ui_actions`, and `board: BoardSnapshot` (including `plan_ready`, `notes` and `open_readings`) so a browser reload restores both the chat and the right-hand Student File board from the server.
- **Error statuses**: `400 bad_request` (invalid JSON, non-UUID `submission_id`, both `message` and `event` set, unknown chip/prerequisite) · `404 not_found` (unknown `session_id` or worker resource) · `409 invalid_phase | submission_conflict` · `502 provider_error` (worker returned 502/503/504) · `504 provider_timeout` (`ana_chat` exceeded `ANA_LLM_TIMEOUT_S`).

TypeScript shapes are in `frontend/src/api/types.ts`. `frontend/src/api/ana-extensions.ts` only re-exports them.
`AnaTurn` is `AnaResponse` plus `language`. `AnaAction` covers the base actions, and `ExtraAction` adds `update_notes`
and `ask_open_question`. The Pydantic shapes stay in `backend/app/ana.py`, `prescription.py` and `diagnosis.py`, not in
`schemas.py`. There, `ui_actions[].payload` and `board` are plain objects, so the TypeScript types describe their contents.

## Legacy pack/Max contract (preserved)

Source of truth for types: `backend/app/schemas.py` (Pydantic) and its mirror `frontend/src/api/types.ts`.
Base URL: `/api`. JSON everywhere except `POST /attempt` (multipart).
Every session-scoped response extends **SessionMeta**:

```json
{ "session_id": "s_8f2a", "phase": "confirm",
  "graph": { "nodes": [{"id": "identity", "state": "root_gap"}], "backtrack_path": ["eigval","char_poly","identity"] },
  "session_cost_eur": 0.0042, "leaks_blocked": 0 }
```

Errors: HTTP 4xx/5xx with `{ "error": "invalid_phase", "message": "..." }`.
Error codes: `invalid_phase`, `not_found`, `bad_answer_format`, `llm_unavailable`, `budget_exceeded`.

---

## Phase machine

```
entry=upload:     upload ──/attempt──▶ confirm
entry=readiness:  readiness ──/readiness/answer (until next_item=null)──▶ confirm
                                                   (or done if no gap found)
confirm ──/confirm agrees=true──▶ challenge
confirm ──/confirm agrees=false─▶ confirm   (alternative diagnosis promoted; 2nd "no" → challenge on best guess)
challenge ──/challenge/answer (2 correct in a row on root node)──▶ teach_max
teach_max ──/max (n turns) … /examine fixed=true──▶ retry_original
teach_max ──/examine fixed=false, attempt 1──▶ teach_max (Max stays confused, new round)
teach_max ──/examine fixed=false, attempt 2──▶ escalated   (EscalationBrief created)
retry_original ──/original/answer correct──▶ done (ProofOfUnderstanding)
retry_original ──/original/answer wrong────▶ retry_original (feedback, no answer revealed)
```

Calling an endpoint in the wrong phase → `409 invalid_phase`.

## Node colouring rules (backend computes, frontend only renders)

| Event | Effect |
|---|---|
| Diagnosis | nodes in `backtrack_path` → `on_path`; root → `root_gap` |
| 1 correct challenge on root | root → `shaky` |
| Examiner `fixed=true` | root → `mastered` |
| Original solved | every `on_path` node → `mastered` |
| Readiness item correct / wrong | that node → `mastered` / `root_gap` candidate |

Frontend animates `backtrack_path` in order (target first, root last), ~400 ms per node.

---

## Endpoints

### Static
| Method | Path | Response |
|---|---|---|
| GET | `/api/health` | `HealthResponse` `{ "ok": true, "llm_provider": "bedrock" \| "openrouter" \| "mock" }` |
| GET | `/api/modes` | `ModeInfo[]` `[{ "mode": "tum", "pack_id": "linalg_tum", "title": {...}, "branding": {...} }]` |
| GET | `/api/packs/{pack_id}` | `PublicPack` (answers stripped) |

### Session
| Method | Path | Body | Response |
|---|---|---|---|
| POST | `/api/sessions` | `CreateSessionRequest` | `SessionResponse` (phase `upload` or `readiness`) |
| GET | `/api/sessions/{id}` | – | `SessionResponse` (resume after reload) |
| POST | `/api/sessions/{id}/attempt` | multipart: `image` (jpg/png, ≤1600px long side, client-resized) **or** `text` (typed steps, one per line) **or** `demo_attempt_id` | `AttemptResponse` |
| POST | `/api/sessions/{id}/readiness/answer` | `ReadinessAnswerRequest` | `ReadinessAnswerResponse` |
| POST | `/api/sessions/{id}/confirm` | `ConfirmRequest` | `ConfirmResponse` |
| POST | `/api/sessions/{id}/challenge/answer` | `ChallengeAnswerRequest` | `ChallengeAnswerResponse` |
| GET | `/api/sessions/{id}/max/opening` | – | `MaxOpeningResponse` (Max states his confusion) |
| POST | `/api/sessions/{id}/max` | `MaxMessageRequest` | `MaxMessageResponse` |
| POST | `/api/sessions/{id}/examine` | – | `ExamResponse` |
| POST | `/api/sessions/{id}/original/answer` | `OriginalAnswerRequest` | `OriginalAnswerResponse` |

### Org + cost
| Method | Path | Response |
|---|---|---|
| GET | `/api/insights?mode=tum` | `InsightsResponse` (lecturer heatmap / volunteer escalations) |
| GET | `/api/cost?session_id=…` | `CostResponse` (omit session_id → totals only) |

---

## Answer formats

`answer` is always JSON. Backend normalises strings ("1/2", "-3", "0.5").

| format | example answer | check |
|---|---|---|
| `number` | `-5` or `"-5"` | abs diff ≤ tolerance |
| `fraction` | `"7/12"` | `Fraction` equality (accepts equivalent forms, `0.5` = `"1/2"`) |
| `set` | `[5, 2]` | order-free multiset equality |
| `vector` | `[4, 6]` | element-wise |
| `matrix` | `[[2,1],[4,3]]` | element-wise |
| `poly` | `[1, -7, 10]` | coefficients, highest degree first |
| `choice` | `"B"` | exact |

The frontend renders inputs per format: one text box (number/fraction/choice), comma list (set/vector/poly), 2×2 grid (matrix).

---

## Example payloads

**POST /api/sessions**
```json
{ "mode": "tum", "entry": "upload", "learner_lang": "ar" }
```
→
```json
{ "session_id": "s_8f2a", "phase": "upload", "mode": "tum", "pack_id": "linalg_tum", "learner_lang": "ar",
  "original_problem": { "challenge_id": "orig_eig_1", "node_id": "eigval",
    "prompt_md": "Find all eigenvalues of $A=\\begin{pmatrix}4&1\\\\2&3\\end{pmatrix}$.", "answer_format": "set" },
  "graph": { "nodes": [{"id":"eigval","state":"unknown"}], "backtrack_path": [] },
  "session_cost_eur": 0, "leaks_blocked": 0 }
```

**POST /api/sessions/s_8f2a/attempt** (multipart `image=@sheet1.jpg`) →
```json
{ "phase": "confirm",
  "steps": [ {"index":0,"content":"det(A - λ) = det [[4-λ, 1-λ],[2-λ, 3-λ]]"},
             {"index":1,"content":"= (4-λ)(3-λ) - (1-λ)(2-λ) = 10 - 4λ"},
             {"index":2,"content":"λ = 2.5"} ],
  "diagnosis": { "root_node_id": "identity", "misconception_id": "identity_all_entries",
    "misconception_text": "You subtracted λ from every entry of A, not only from the diagonal.",
    "evidence_step_index": 0, "evidence_quote": "[[4-λ, 1-λ],[2-λ, 3-λ]]", "confidence": 0.91,
    "explanation_md": "Your determinant work is fine — the problem starts one step earlier, when you built $A-\\lambda I$.",
    "alternatives": [ {"root_node_id":"char_poly","misconception_id":"char_poly_det_minus_lambda","confidence":0.06} ] },
  "graph": { "nodes": [...], "backtrack_path": ["eigval","char_poly","identity"] },
  "session_id": "s_8f2a", "session_cost_eur": 0.0061, "leaks_blocked": 0 }
```

**POST /api/sessions/s_8f2a/max** `{ "message": "λI only has λ on the diagonal, the off-diagonal entries are 0" }` →
```json
{ "reply": "Wait… so for A − λI the 1 and the 2 just stay? Why does I have zeros there?",
  "reply_native": "…", "mood": "wavering", "turn": 3,
  "terms_highlighted": [ {"de":"Einheitsmatrix","en":"identity matrix"} ],
  "phase": "teach_max", "session_cost_eur": 0.0089, "leaks_blocked": 0, "graph": {...}, "session_id": "s_8f2a" }
```

**POST /api/sessions/s_8f2a/examine** →
```json
{ "fixed": true, "attempt": 1,
  "scores": { "correctness": 3, "clarity": 2, "terminology": 2 },
  "evidence_quotes": ["λI only has λ on the diagonal, the off-diagonal entries are 0"],
  "terms_used_correctly": [ {"de":"Einheitsmatrix","en":"identity matrix"} ],
  "verdict_md": "You fixed Max's exact misconception and explained *why* the off-diagonal stays.",
  "phase": "retry_original", "graph": {...}, "session_id": "s_8f2a", "session_cost_eur": 0.0121, "leaks_blocked": 0 }
```

---

## Rules both sides rely on

1. **Answers never leave the backend** — `PackChallenge.answer` and `OriginalProblem.answer` are stripped from every response.
2. **LLM output is validated** against the Pydantic models; `root_node_id`/`misconception_id` must exist in the pack, otherwise retry once, then fall back to the highest-confidence valid candidate.
3. **Guard** runs on every Max reply and every `explanation_md`/`feedback_md`; a leaked final answer is replaced and `leaks_blocked += 1`.
4. **Cost** is logged per LLM call (role, model, tokens, eur) and summed into `session_cost_eur`.
5. `MOCK_LLM=1` makes every agent return deterministic pack-based output (uses `demo_attempts`) — use it for frontend dev and to save the OpenRouter budget.
