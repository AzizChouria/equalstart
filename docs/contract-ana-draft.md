# Draft Contract Section for `CONTRACT.md` — Ana Chat Orchestrator & Prescription Extensions

> **For Hamza:** Below is the drop-in section for `CONTRACT.md` covering `POST /api/chat` and `GET /api/chat/{session_id}` (`backend/app/ana.py` + `backend/app/prescription.py`), followed by the exact schema additions from `frontend/src/api/ana-extensions.ts` to fold into `backend/app/schemas.py` and `frontend/src/api/types.ts`.

---

### Ana chat orchestrator and study-plan prescription

| Method | Path | Request model | Response model |
|---|---|---|---|
| POST | /api/chat | AnaRequest | AnaResponse |
| GET | /api/chat/{session_id} | — | AnaSessionView |

Ana is a deterministic 10-stage state machine in `backend/app/ana.py` that orchestrates the existing mentor, course, student, diagnostic, and learning endpoints in-process over ASGI (`httpx.ASGITransport`):

```text
intake_goal → show_prerequisites → intake_background → request_material → check
  → language_followup → diagnosis → prescription → first_dose → done
```

Code decides every state transition, which worker route to call, and which facts exist about the student. The model (`role="ana_chat"`, `mid` tier in `backend/app/model_config.py`) only:
1. Turns free-text replies during the four intake stages (`intake_goal`, `show_prerequisites`, `intake_background`, `request_material`) into a validated `AnaIntent` (`set_goal`, `give_background`, `continue`, `skip`, `change_goal`, `unclear`). Chips and structured events bypass the model completely.
2. Phrases Ana's short reply (`AnaText`, validated by `check_text` to at most 3 sentences and at most 1 `?`) from the stage's deterministic draft template (`draft_text`) and stored `facts`.

Ana never generates quiz questions or grades answers. When Ana emits a `show_question` action, the client posts the student's answer directly to the worker route named in `payload.answer.path` (`/api/mentor/{id}/answer` or `/api/students/{sid}/diagnostic/answer`), where deterministic code grades it; the client then sends `event: { type: "answer_graded", question_id }` to `POST /api/chat`, and Ana reads the graded outcome from SQLite. During `check` and `language_followup`, Ana only acknowledges that the answer was saved and never reveals whether it was right or wrong.

#### Stage behavior

1. **`intake_goal`**: Opening a session (`POST /api/chat` with `session_id: null` and no message/event) creates `"ana_" + uuid4().hex` in `intake_goal` and emits `show_chips` for quick goal selection (`"Java"`, `"Machine learning"`).
2. **`show_prerequisites`**: Setting a goal (`chip="goal"` or `intent="set_goal"`) calls `POST /api/mentor` and emits `show_prerequisites` plus `"Looks right"` (`continue`) and `"Change subject"` (`change_goal`) chips.
3. **`intake_background`**: Steps through four background slots in order: `prior_languages` → `spoken_languages` → `explanation_language` (`"de" | "en" | "fr" | "ar"`) → `confidence` (a single card rating all prerequisites from `1` to `5`, submitted in one turn via `chip="confidence_all"` with value `"p0:1,p1:4,p2:4"`). When the goal is `"Java"`, `prior_languages` includes `"Pascal"`, and `spoken_languages` includes French (`"Français" | "francais" | "french" | "fr"`), `maybe_bridge()` rebuilds the mentor plan once with `background="fr_pascal"` (placing `"Programming fundamentals"` first, preserving matching confidence ratings, and re-emitting `show_prerequisites`).
4. **`request_material`**: Emits a single `request_upload` card listing all open prerequisite slots (`slots: UploadSlot[]`) alongside a `"Skip all"` chip (`chip="skip_all"`). Submitting uploaded PDFs sends `chip="materials"` with value `"p0:<course_id>,p2:<course_id>"` (or a single `pdf_uploaded` event), which verifies each course via `GET /api/courses/{course_id}` and attaches it via `POST /api/mentor/{mentor_id}/material`.
5. **`check`**: Queues up to `CHECKS_PER_SESSION = 2` prerequisites (`check_queue`), ordered by attached PDF first and lowest self-rated confidence next. For each queued prerequisite, calls `POST /api/mentor/{mentor_id}/check` and emits `show_question` (`source="mentor"`). During `check` and `language_followup`, `ask_check_question()` stops as soon as `question["id"] in ("practice", "reassessment")` (`DOSE_QUESTIONS`), holding those two questions back for `first_dose`. If a check fails to build (`502 provider_error` from `503 mentor_unavailable`), Ana notes which subject was skipped and moves to the next queued prerequisite.
6. **`language_followup`**: Entered automatically when:
   - The active mentor question's `id` is in `LANGUAGE_PROBES` (`"notation"` or `"terminology"` in the 6-stage `fr_pascal` bridge), or
   - A non-bridge check finishes with a missed German (`language == "de"`) question and an attached `course_id` supports the course-first Java diagnostic (`POST /api/students` → `POST /api/students/{sid}/diagnostic/next`), which asks `show_question` (`source="diagnostic"`).
7. **`diagnosis`**:
   - Emits `update_graph` with `graph: RichGraph` (including `bring: { prior_languages, spoken_languages }` and per-node `gap`, `detail`, `answers_right`, `answers_total`, `evidence` with `correct_choice` stripped, `pdf_refs`, `history`, and `rating_differs` when `confidence >= 4` on a gap or `confidence <= 2` on `demonstrated`) and, when supported by graded answers, `show_finding` (`gap_type: "terminology" | "concept" | "mixed"`, with `detail: ["notation"]` when the symbol differed rather than the German word).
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

- **Idempotency (`submission_id` + `payload_hash`)**: Every `POST /api/chat` request requires a UUID `submission_id`. The server hashes `{"session_id", "message", "event"}` with SHA-256 and stores `(submission_id, session_id, payload_hash, response)` in `ana_requests`. Replaying the same `submission_id` with an identical payload returns the stored `AnaResponse` without re-running the turn. Reusing a `submission_id` with a different payload returns `409 submission_conflict`.
- **504 checkpointing (`state["pending"]`)**: Each turn runs inside a per-session `asyncio.Lock`. After stage transitions and worker calls complete, the server saves `state["pending"] = { submission_id, payload_hash, facts, ui, user_text }` and registers `submission_id` in `ana_requests` with `response = NULL` *before* calling `write_message()`. Model calls in `ana.py` are bounded by `ANA_LLM_TIMEOUT_S` (20 s). If `write_message()` times out (`504 provider_timeout`), retrying with the **same `submission_id`** resumes from `state["pending"]` at the message-generation step instead of invoking workers twice. Sending a *different* `submission_id` while `state["pending"]` is set returns `409 invalid_phase`.
- **Template fallback on model outage**: When `ana_chat` raises `LLMUnavailable` during `parse_intent()` or `write_message()`, the turn does not fail. It re-renders the current stage's `ui_actions`, uses the deterministic stage template from `draft_text(state, facts)`, and prefixes Ana's message with `"I'm having trouble reaching my model, here's what I can still do."` All chips, cards, uploads, and code-graded questions continue to work.
- **Session & board restoration (`GET /api/chat/{session_id}`)**: Returns `AnaSessionView`, which contains the full conversation `history` in `messages`, the current `stage`, the latest pending `ui_actions`, and `board: BoardSnapshot` (including `plan_ready`) so a browser reload restores both the chat and the right-hand Student File board from the server.
- **Error statuses**: `400 bad_request` (invalid JSON, non-UUID `submission_id`, both `message` and `event` set, unknown chip/prerequisite) · `404 not_found` (unknown `session_id` or worker resource) · `409 invalid_phase | submission_conflict` · `502 provider_error` (worker returned 502/503/504) · `504 provider_timeout` (`ana_chat` exceeded `ANA_LLM_TIMEOUT_S`).

---

### Shapes to fold into `backend/app/schemas.py` and `frontend/src/api/types.ts` (from `ana.py`, `prescription.py`, and `frontend/src/api/ana-extensions.ts`)

#### 1. TypeScript definitions (`frontend/src/api/ana-extensions.ts` → `frontend/src/api/types.ts`)

```ts
export type AnaStage =
  | "intake_goal"
  | "show_prerequisites"
  | "intake_background"
  | "request_material"
  | "check"
  | "language_followup"
  | "diagnosis"
  | "prescription"
  | "first_dose"
  | "done";

export interface AnaChip {
  chip: string;
  value: string;
  label: string;
  prerequisite_id?: string;
}

/** show_chips can also carry a multi-row rating card (1–5 confidence per prerequisite) and a single submit chip. */
export interface ChipGroup {
  id: string;
  label: string;
  selected: number | null;
  options: { value: string; label: string }[];
}
export interface ChipsExtra {
  groups?: ChipGroup[];
  submit?: { chip: string; label: string };
}

/** request_upload is one card: `slots` lists every prerequisite that can still receive an optional PDF. */
export interface UploadSlot {
  prerequisite_id: string;
  prerequisite: string;
  reason: string;
}
export interface UploadExtra {
  slots?: UploadSlot[];
}

export type AnaEvent =
  | { type: "answer_graded"; question_id: string }
  | { type: "pdf_uploaded"; course_id: string; prerequisite_id: string }
  | ({ type: "chip_selected" } & Pick<AnaChip, "chip" | "value" | "prerequisite_id">);

export type AnaRequest = { submission_id: string; session_id?: string | null } & (
  | { message?: string | null; event?: null }
  | { event: AnaEvent; message?: null }
);

export type AnaFinding =
  | (GapFinding & { label: string; source?: never; detail?: never })
  | {
      source: "mentor";
      gap_type: Exclude<GapFinding["gap_type"], "uncertain">;
      label: string;
      topic?: string;
      evidence: { question_id: string; correct: boolean; observation: string }[];
      detail: ("notation" | "terminology" | "concept" | "application")[];
    };

export type FindingWithTopic = AnaFinding & { topic?: string };

/** Both sides are short terms (at most 3 words); `gloss` is an optional explanation. */
export interface TermPair {
  de: string;
  explanation: string;
  gloss?: string | null;
}

export interface PlanItemExtra {
  first_step_md?: string;
  verify_md?: string;
  term_bridge?: TermPair[];
}

export interface RoadmapExtra {
  source?: "large" | "mid" | "default";
  source_label?: string;
}

export interface Roadmap {
  goal: string;
  items: (Priority & { label: string })[];
}

export type RichRoadmap = Omit<Roadmap, "items"> &
  RoadmapExtra & {
    items: (Roadmap["items"][number] & PlanItemExtra)[];
  };

/** The first dose: the mentor's practice question comes with its lesson, the fresh question (reassessment) without it. */
export interface DoseExtra {
  phase?: "practice" | "reassessment";
  lesson?: { topic: string | null; text_md: string | null; term_bridge: TermPair[] };
}

export type AnaQuestionAction =
  | ({
      source: "mentor";
      question: NonNullable<MentorRun["question"]>;
      answer: {
        method: "POST";
        path: string;
        assessment_source: NonNullable<MentorRun["assessment_source"]>;
        assessment_id: string;
        choice_null_means: string;
      };
    } & DoseExtra)
  | {
      source: "diagnostic";
      question: CourseQuestion;
      answer: { method: "POST"; path: string };
    };

export type ShowQuestionPayload = AnaQuestionAction;
export type MentorQuestionPayload = Extract<ShowQuestionPayload, { source: "mentor" }> & DoseExtra;
export type DiagnosticQuestionPayload = Extract<ShowQuestionPayload, { source: "diagnostic" }>;

/** What a check showed for one prerequisite, read by the server from the stored run. Present once the prerequisite was checked. */
export interface GraphEvidence {
  question_id: string;
  language: string;
  prompt: string;
  student_answer: string;
  result: "right" | "not right" | "unsure";
}
export interface PdfRef {
  pdf_page: number;
  source_slide?: number | null;
  excerpt?: string;
}
export type GraphGap = "terminology" | "concept" | "mixed" | "not_sure";
export interface GraphNodeExtra {
  gap: GraphGap | null;
  detail: string[];            // ["notation"] when a terminology gap is really about notation
  answers_right: number;       // counts, not percentages ("3 of 4 answers right")
  answers_total: number;
  evidence: GraphEvidence[];
  pdf_refs: PdfRef[];
  /** What the node was before the first lesson's fresh question was answered right. */
  history: { was: GraphGap | null; detail: string[] } | null;
  rating_differs: boolean;     // confidence >= 4 and a gap, or confidence <= 2 and demonstrated
}

export interface RichGraph {
  target: string;
  nodes: ({
    id: string;
    state: ConceptProgress["state"];
    label: string;
    confidence: number | null;
  } & Partial<GraphNodeExtra>)[];
  bring?: { prior_languages: string[]; spoken_languages: string[] };
}
export type GraphPayload = RichGraph;

export type AnaAction =
  | { type: "show_prerequisites"; payload: { goal: string; prerequisites: { id: string; subject: string; reason: string }[] } }
  | { type: "request_upload"; payload: { prerequisite_id: string; prerequisite: string; reason: string; optional: boolean } & UploadExtra }
  | { type: "show_question"; payload: ShowQuestionPayload }
  | { type: "update_graph"; payload: { graph: GraphPayload } }
  | { type: "show_finding"; payload: { finding: FindingWithTopic } }
  | { type: "show_prescription"; payload: { roadmap: RichRoadmap } }
  | { type: "start_module"; payload: { module_id: string; concept: string } }
  | { type: "show_chips"; payload: { chips: AnaChip[] } & ChipsExtra };

export interface AnaMessage {
  role: "ana" | "user";
  text_md: string;
}

export interface AnaResponse {
  session_id: string;
  stage: AnaStage;
  messages: AnaMessage[];
  ui_actions: AnaAction[];
}

export interface BoardSnapshot {
  goal: string | null;
  prerequisites: { id: string; subject: string; reason: string }[];
  graph: GraphPayload | null;
  finding: FindingWithTopic | null;
  roadmap: RichRoadmap | null;
  module_id: string | null;
  question: ShowQuestionPayload | null;
  /** False while the plan is still being written in the background. */
  plan_ready?: boolean;
}

export type AnaSessionView = AnaResponse & { board: BoardSnapshot };

export interface MentorAnswerBody {
  question_id: string;
  choice: number | null; // null = "I don't know yet"
  assessment_source: "reviewed" | "ai";
  assessment_id: string;
}
```

#### 2. Python Pydantic equivalents (`backend/app/ana.py` & `backend/app/prescription.py`)

| Model | Defined in | Fields & Constraints |
|---|---|---|
| `AnaEvent` | `backend/app/ana.py` | `extra="forbid"`; `type: Literal["answer_graded", "pdf_uploaded", "chip_selected"]`; `question_id: str \| None` (≤120); `course_id: str \| None` (≤80); `prerequisite_id: str \| None` (≤8, `"p0".."p3"`); `chip: str \| None` (≤40); `value: str \| None` (≤600). |
| `AnaRequest` | `backend/app/ana.py` | `extra="forbid"`; `submission_id: str` (validated via `UUID(value)`); `session_id: str \| None` (≤80); `message: str \| None` (≤2000); `event: AnaEvent \| None` (mutually exclusive with `message`). |
| `AnaMessage` | `backend/app/ana.py` | `role: Literal["ana", "user"]`; `text_md: str`. |
| `UiAction` | `backend/app/ana.py` | `type: Literal["show_prerequisites", "request_upload", "show_question", "update_graph", "show_finding", "show_prescription", "start_module", "show_chips"]`; `payload: dict[str, Any]`. |
| `AnaResponse` | `backend/app/ana.py` | `session_id: str`; `stage: str`; `messages: list[AnaMessage]`; `ui_actions: list[UiAction]`. |
| `AnaSessionView` | `backend/app/ana.py` | Extends `AnaResponse` with `board: dict[str, Any]` (`BoardSnapshot`). |
| `TermPair` | `backend/app/prescription.py` | `extra="forbid"`; `de: str` (1..300 chars, shortened to ≤3 words by `short_term()`); `explanation: str` (1..300 chars, shortened to ≤3 words); `gloss: str \| None = None` (`"headword: short explanation"`). |
| `PlanItem` | `backend/app/prescription.py` | `extra="forbid"`; `order: int`; `concept_id: str`; `label: str`; `why_md: str` (1..600); `builds_on: list[str]`; `first_step_md: str` (1..600); `verify_md: str` (1..600); `term_bridge: list[TermPair]`. |
| `Plan` | `backend/app/prescription.py` | `extra="forbid"`; `goal: str`; `items: list[PlanItem]` (`min_length=1`). Returned by `prescribe()` with `source: Literal["large", "mid", "default"]` and `source_label: str`. |
