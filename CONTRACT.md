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
| GET | /api/mentor/{id}/feedback?assessment_id=… | — | MentorFeedback |
| POST | /api/mentor/{id}/reflection | MentorReflection | MentorReflection |
| POST | /api/courses/{id}/marked-slide?page=… | Multipart PDF and saved excerpt | PNG |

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
draft key. A disagreement or ambiguous answer triggers up to two simpler drafts. If no draft
passes verification, creation returns a retryable 503 `mentor_unavailable` before saving.
One check per prerequisite can be saved in each plan. `select` resumes a saved
check by prerequisite index. `progress` reports every prerequisite's sampled status, next
action, and source evidence. When there is more than one check, send `assessment_id`
with each answer. Identical retries return the current record. Stale or mismatched
submissions return 409. Send `choice: null` when the learner doesn't know yet.
It is recorded as a skill to practise. Java learners can opt into the generated French Pascal bridge
with `background=fr_pascal` to collect separate notation and terminology evidence.
Started checks retain their original question sequences.

The feedback endpoint returns only submitted answers, with a true, false, or
unanswered result, the correct choice, and a short explanation on new checks.
It also returns the learner's saved reflection, if any. The mentor workspace
opens the fresh question directly after practice feedback. Clients can still
save a reflection before reassessment, and identical submissions are safe.
When the check uses a PDF, its saved citation is available after the first answer.
The marked-slide endpoint checks the original PDF hash and saved excerpt before
highlighting matching text on the page. If it cannot place the highlight, the
saved quotation remains available.

Pass an analyzed `syllabus_course_id` when starting a plan to ground recommendations in
the target syllabus. The server resolves model-selected references to verified PDF excerpts;
`syllabus_evidence` is keyed by prerequisite index. Prior material stays separate and
supplies a source when included in the check. Provider failure returns 503 `mentor_unavailable`.
Plans, material references and answers are persisted in SQLite.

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
