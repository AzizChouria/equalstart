# EqualStart AI

> We recognize what you already know, teach the bridge you need, and verify that you learned it.

EqualStart AI is a course-readiness mentor built at **HackaTUM 2026** for the **Reply — AI on Campus** and **IMC — Technology for Positive Social Impact** challenges.

---

## The Problem

Universities give every enrolled student equal access to lectures and exams, but students do not start from the same position:

- **Different prior curricula:** One first-year computer science student arrives with years of Java or Python experience; another had only a few high-school lessons in Pascal.
- **Language and notation barriers:** An international student who understands variable assignment (*affectation* in French, `:=` in Pascal) can fail an early German lecture question on *Zuweisung* (`=` vs. `==` in Java)—not because they lack the concept, but because the terminology and symbols changed.
- **Misplaced remediation:** Generic chatbots and quizzes treat every wrong answer the same, forcing students to relearn concepts they already understand or handing out final answers without verifying understanding.

EqualStart AI separates **terminology and notation gaps** from **conceptual gaps** using follow-up evidence, builds a dependency-ordered study plan grounded in real course material, and verifies learning with a fresh reassessment.

---

## What Ana Does

The live app starts in **Readiness Studio**. Enter a course, optionally upload material, and finish the prerequisite checks. If a skill still needs practice, **Continue with Ana** opens short follow-up questions and a concise revision plan. Ana can suggest German vocabulary when the upcoming course is in German.

The recorded Ana-first demo uses a two-column workspace (`frontend/src/screens/AnaChat.tsx`):

- **Left pane — Chat with Ana:** Guided conversation with quick-reply chips, multi-prerequisite confidence rating and PDF upload cards, inline readiness checks, a first lesson + practice + fresh verification question, and free-text support in the student's chosen explanation language (`en`, `de`, `fr`, `ar`).
- **Right pane — Live "Student file" board (`frontend/src/components/StudentFile.tsx`):** Updates from Ana's structured `ui_actions` as the session progresses—showing target prerequisites (`What to know first`), the three-column interactive readiness graph (`Your readiness graph`), evidence-backed diagnostic findings (`What the checks show`), the ordered study plan (`Your plan`), and the learning module.

### Ana's 10-Stage Machine

```text
intake_goal → show_prerequisites → intake_background → request_material → check
  → language_followup → diagnosis → prescription → first_dose → done
```

1. **`intake_goal` & `show_prerequisites`:** The learner picks or types a target subject (e.g., *Java* or *Machine learning*). Ana calls the mentor worker (`POST /api/mentor`) to suggest 3–4 concrete prerequisite areas with reasons and multilingual PDF search terms.
2. **`intake_background`:** Collects prior programming languages, spoken languages, preferred explanation language (`de`, `en`, `fr`, `ar`), and a 1–5 confidence rating per prerequisite. When a Java learner knows **Pascal** and speaks **French**, Ana automatically activates the **French Pascal → German Java bridge** (`background="fr_pascal"`), placing *Programming fundamentals* first.
3. **`request_material`:** The learner can optionally attach course PDFs (up to **1,000 pages / 50 MiB** of selectable text for focused mentor uploads, or **20 pages / 8 MiB** for full course analysis) to any prerequisite, or skip directly to checks.
4. **`check` & `language_followup`:** Ana runs up to two prerequisite checks (`CHECKS_PER_SESSION = 2`), prioritizing prerequisites with an uploaded PDF first and lowest confidence next:
   - Each check asks only its diagnostic questions during `check` / `language_followup` and holds back its `practice` and `reassessment` questions (`DOSE_QUESTIONS`) for the **first dose** (`first_dose`).
   - Standard checks ask **foundation** (prerequisite skill in a familiar context) and **transfer** (applying it to a target-course task).
   - The **`fr_pascal` bridge** asks a 4-question diagnostic sequence (`foundation` in French/Pascal → `notation` in French testing Java `=` vs `:=`/`==` → `terminology` in French testing German *Zuweisung* → `transfer` in German/Java) to isolate concept, notation, and terminology evidence.
   - When a non-bridge check with an uploaded Java course PDF misses a German question, Ana triggers the course-first diagnostic follow-up (`/api/students/{sid}/diagnostic/...`) in French or English.
5. **`diagnosis` & Three-Column Readiness Graph:**
   - Maps graded answers into an evidence-backed finding (`terminology` [with optional `notation` detail], `concept`, `mixed`, or `not_sure_yet` when evidence is thin or the learner chose *"I don't know yet"*).
   - Starts prefetching the `large`-tier study plan in a background thread pool (`PLAN_POOL` → `ana_plans` table in SQLite) so the prescription is ready without waiting when the student asks for their plan.
   - Updates the **three-column readiness graph (`frontend/src/components/ReadinessGraph.tsx`)**:
     - **Column 1 — `What you bring`:** Displays the learner's prior programming languages and spoken languages.
     - **Column 2 — `Prerequisites`:** Interactive, keyboard-accessible buttons for each prerequisite showing its state icon and text (`Demonstrated`, `Needs practice`, `Not assessed`), **gap badges** (`Terminology`, `Terminology · notation`, `Concept`, `Mixed`, `Not sure yet`), check answer counts (`"3 of 4 answers right"`), **`"Self-rating differs"`** when self-reported confidence contradicts the check (`confidence >= 4` with a gap, or `confidence <= 2` when demonstrated), and post-lesson history (`"was: Terminology gap"`).
     - **Column 3 — `Goal`:** Target course and checked prerequisite counter (`"2 of 3 prerequisites checked"`), joined by dynamic SVG connectors.
     - **Interactive node side panel:** Clicking or pressing `Enter` on any prerequisite opens a detail panel with the gap explanation, every recorded question prompt, the student's answer and graded result (`Right`, `Not right`, `You said you did not know yet`), cited PDF slide/page numbers, and that prerequisite's step from the study plan.
6. **`prescription`:** Displays the personalized study plan generated by `backend/app/prescription.py` on the `large` tier (Claude Sonnet 5.5 via OpenRouter), validated in code for topological order, gap coverage, and short verified term bridges (`TermBridge.tsx`), with automatic fallback (`Sonnet → retry with error → Haiku → Default order`) visibly labeled in the UI. When plan item 1 has a lesson ready, Ana offers **`Start step 1`**.
7. **`first_dose` & `done` (Lesson → Practice → Fresh Unseen Question):**
   - Clicking **`Start step 1`** resumes plan item 1's check for its two held-back stages (`practice` and `reassessment`) or launches the course-first learning module:
     - **Step 1 — Lesson + Practice (`phase: "practice"`):** Displays the mentor's short bridge lesson and the plan's **Term bridge** table alongside a guided practice question, graded deterministically by code.
     - **Step 2 — Fresh Unseen Question (`phase: "reassessment"`):** Hides the lesson and term bridge and presents an unaided fresh transfer question, also graded by code. **How the fresh question is built:** it uses new variable names, values, and wording to test applying the skill in the target course, and is written (and blind-verified by `quiz_solver`) when the check is first built (`POST /api/mentor/{id}/check`), then held back on the server—not generated after the student's mistake.
     - **Step 3 — Honest Verification & History (`done`):** Only a correct answer on the fresh question moves the prerequisite node on the readiness graph to **`Demonstrated`** while preserving its history badge (`"was: Terminology gap"` / `"was: Concept gap"`) and quoting the student's winning answer. If the student misses the fresh question or selects *"I don't know yet"*—even after answering the practice question right—the node stays **`Needs practice`** with its original gap badge, and Ana states honestly that it still needs practice and gives the next concrete step.

The classic step-by-step course flow (`Onboarding → Upload → Analysis → Diagnostic → Priorities → Learn → Progress`) also remains accessible via URL hash routes (`#/onboarding`, `#/upload`, etc.).

---

## Deterministic Code vs. AI Roles

Code owns control flow, grading, state, validation, and persistence. LLMs are only called through `backend/app/llm.py` using tier assignments from `backend/app/model_config.py`.

### Deterministic Responsibilities (Python & TypeScript)

| Component | What Deterministic Code Owns |
|---|---|
| **Ana stage machine** (`backend/app/ana.py`) | Stage transitions (`STAGES`), chip parsing (`chip_command`), check queue prioritization (`check_queue`), `fr_pascal` bridge activation (`maybe_bridge`), holding back `DOSE_QUESTIONS` (`practice`, `reassessment`) for `first_dose`, background plan prefetching (`PLAN_POOL` / `ana_plans`), finding aggregation (`mentor_finding`), `"Self-rating differs"` detection, `history` tracking (`was`), template fallbacks (`draft_text`), and board snapshots (`board()`). |
| **Answer grading** (`backend/app/mentor.py`, `backend/app/diagnostics.py`, `backend/app/learning.py`) | Every check, diagnostic, practice, and fresh reassessment answer is graded deterministically on the backend. Answer keys never leave the server; Ana never grades answers or reveals correctness during a check. |
| **PDF extraction & provenance** (`backend/app/courses.py`) | PyMuPDF text extraction, bottom-12% standalone slide-footer detection (`source_slide` vs. `pdf_page`), 35-word passage indexing, keyword/IDF selection of up to 24 passages for long PDFs (`select_passages`), acyclic dependency graph check (`TopologicalSorter`), and verbatim excerpt verification. |
| **Prescription validation** (`backend/app/prescription.py`) | `check_plan()` enforces sequential `1..N` numbering, known/unique `concept_id`s, inclusion of all prerequisites with findings, and topological `builds_on` ordering. `bridge_for()` and `short_term()` enforce ≤3-word terms (extracting headwords from `gloss` if needed) where the German term appeared in the check's question prompt or correct choice and its translation appeared there or in the check's lesson. |
| **Idempotency & persistence** (`backend/app/db.py`, `ana.py`, `students.py`, `learning.py`) | SQLite storage (`ana_sessions`, `ana_plans`, `ana_requests`, `mentor_runs`, `courses`, `course_students`, `course_modules`, `llm_calls`), `submission_id` + SHA-256 payload-hash deduplication (`409 submission_conflict` on mismatch), pending-turn checkpointing across `504 provider_timeout`, and per-call token/EUR cost ledger. |

### AI Roles & Tiers (`backend/app/model_config.py`)

| Role (`ROLE_TIER`) | Tier | Provider & Default Model (`.env.example`) | Session Budget (`BUDGET_EUR`) | Responsibility |
|---|---|---|---|---|
| `ana_chat` | `mid` | AWS Bedrock (`eu-central-1`) · `eu.anthropic.claude-haiku-5-5` | €0.03 (`DEFAULT_BUDGET_EUR`) | Rewrites Ana's stage template into warm, concise prose (≤3 sentences, ≤1 question) in the learner's explanation language and parses free-text replies into `AnaIntent`. |
| `readiness_mentor` | `mid` | AWS Bedrock (`eu-central-1`) · `eu.anthropic.claude-haiku-5-5` | €0.03 | Suggests 3–4 prerequisites with multilingual search terms (`MentorPlan`) and drafts 4- or 6-question readiness checks (`MentorCheckDraft` / `MentorBridgeDraft`, including the `lesson`, `practice`, and `reassessment` items used in `first_dose`). |
| `quiz_solver` | `mid` | AWS Bedrock (`eu-central-1`) · `eu.anthropic.claude-haiku-5-5` | €0.03 (`DEFAULT_BUDGET_EUR`) | **Blind verifier:** receives all generated check questions (including `practice` and `reassessment`) and their choices *without* the answer key and solves each independently (`QuizSolutions`) before a check can be saved. |
| `course_analyzer` | `mid` | AWS Bedrock (`eu-central-1`) · `eu.anthropic.claude-haiku-5-5` | €0.10 | Extracts course concepts, DE/EN/FR terminology, prerequisite edges, and passage IDs from indexed PDF pages (`AnalysisDraft` / `FocusedAnalysisDraft`). |
| `examiner` | `mid` | AWS Bedrock (`eu-central-1`) · `eu.anthropic.claude-haiku-5-5` | €0.10 | Classifies student reflection text (`accurate` / `check_rule` / `unclear`) to tailor the non-grading reflection acknowledgment in `backend/app/learning.py`. |
| `prescription` | `large` | OpenRouter · `anthropic/claude-sonnet-5.5` | €0.06 (hard cap with `worst_case_eur` pre-check) | Synthesizes the personalized study plan (`Plan`: `why_md`, `first_step_md`, `verify_md`, `term_bridge`, `builds_on`) from stored session facts. |
| `diagnosis_summary` | `large` | OpenRouter · `anthropic/claude-sonnet-5.5` | €0.04 (hard cap) | Writes the diagnosis text in the student's language (`diagnosis.py`). Every point cites a graded answer, and code appends the student's stored answer and rejects text that contradicts the grading. Fallback: Sonnet → `mid` (Haiku) → the fixed text. |
| *(Fallback tier)* | `small` | AWS Bedrock (`eu-central-1`) · `eu.amazon.nova-lite-v1:0` | — | Last live fallback tier in `FALLBACK_TIER` (`large → mid → small`). Never falls back to mocks in normal mode. |

*(Legacy pack/Max roles `reader`, `diagnostician`, `max`, `guard`, and `brief` read their tiers from `modes/*.json` and route through the same `Router`.)*

---

## Quality Controls

1. **Blind Answer-Key Verification (`quiz_solver`):** When `readiness_mentor` drafts a check (both the diagnostic questions and the `practice` / `reassessment` questions held back for `first_dose`), `quiz_solver` solves every question from the prompt and choices (`A`, `B`, `C`) without seeing the draft key. Any disagreement or `"ambiguous"` solution triggers a fresh draft with simpler scenarios; if verification fails twice, the endpoint returns a recoverable `503 mentor_unavailable` rather than saving an unverified quiz.
2. **Code-Checked Study Plan (`prescription.py`):**
   - Forced JSON schema output validated by Pydantic (`extra="forbid"`) and `check_plan()`.
   - Fallback chain: **`large` (Sonnet) → 1 retry on `large` with `previous_error` feedback → `mid` (Haiku) → deterministic code-sorted `"Default order"`** (`plan_from_checks`).
   - `to_roadmap()` and `bridge_for()` overwrite `goal` and item `label`s from stored state, enforce ≤3-word terms (`short_term()`), and strip any `term_bridge` entry unless the German term appeared in the check's recorded question prompts/correct choices and its translation appeared there or in the check's lesson.
   - The UI displays the provenance badge (`"Plan by Sonnet"`, `"Plan by Haiku (fallback)"`, or `"Default order"`).
3. **Evidence-Only Gap Diagnosis & Honest Reassessment:** Selecting *"I don't know yet"* (`choice: null`) records the skill as `not_sure` without fabricating a conceptual or terminology gap. In `first_dose`, a right answer on `practice` never marks a skill demonstrated—only passing the unaided fresh `reassessment` question updates the node to `Demonstrated` (recording `was: <gap>` in `history`), while failing it leaves the node in `Needs practice` without false praise.
4. **Verified PDF Citations:** The LLM only selects integer passage IDs from PyMuPDF-extracted chunks. The server resolves passage IDs to verbatim text, verifies that the normalized excerpt exists on `pdf_page`, and checks `source_slide` against the detected slide footer.
5. **Voice & Leak Guards:** `check_text()` enforces at most 3 sentences and at most 1 question mark per Ana turn. When the LLM is unreachable, Ana prefixes her deterministic stage template with a clear status notice and keeps all interactive chips, cards, and grading working.

---

## Cost & Measured Performance

- **Verified EUR Pricing:** `backend/app/llm.py` requires positive EUR-per-1M-token rates in `.env` before making paid calls (converted from AWS `eu-central-1` and OpenRouter list prices at the ECB reference rate of 27 Nov 2026: `1 EUR = 1.0957 USD`):
  - **`small` (Amazon Nova Lite, Bedrock):** `€0.0712` / 1M input tokens · `€0.2847` / 1M output tokens
  - **`mid` (Claude Haiku 5.5, Bedrock EU profile):** `€0.1004` / 1M input tokens · `€0.5020` / 1M output tokens
  - **`large` (Claude Sonnet 5.5, OpenRouter):** `€1.8253` / 1M input tokens · `€9.1266` / 1M output tokens
- **Per-Call Cost Ledger & Budgets:** Every call is logged to SQLite (`llm_calls`) with role, provider, model, token counts, EUR cost, latency (`ms`), and status (`ok`, `invalid_output`, `provider_error`), queryable at `GET /api/cost`. Sessions exceeding their role budget downgrade one tier (`large → mid → small`), and `prescription.py` pre-checks `worst_case_eur` against its €0.06 hard cap before dispatching a call.
- **Measured on `main` (29 Nov 2026, Path A: French speaker, learned Pascal, goal Java; first check prewarmed):**
  - **~0.1 s** from "Tout passer" to the first question: the Programming fundamentals check is verified once (`backend/scripts/prewarm.py`) and then reused. Without a stored check, building and verifying it takes several seconds.
  - **~36 s** from the first message to the diagnosis in a scripted run (no thinking time); the second prerequisite's check is built and verified live (5–11 s).
  - **€0.039, €0.040 and €0.056** in three complete live runs (diagnosis, Sonnet plan, first dose, fresh question), from `llm_calls`. Roughly €0.04 per run, €0.04–0.06 observed.
  - **15 of 16** live Path A runs since the verifier change (#18) reached the terminology finding. Runs that reuse the prewarmed check are not counted: they replay one stored check.
  - **235** backend tests pass (`uv run pytest -q`).

---

## Run Locally

### 1. Configure `.env`

Copy `.env.example` to `.env` in the repository root and fill in your credentials (never commit `.env` or real keys):

```bash
cp .env.example .env
```

Key variables in `.env.example`:
- `LLM_PROVIDER=bedrock` and `MOCK_LLM=0`
- `AWS_REGION=eu-central-1` (plus `AWS_PROFILE` or exported AWS credentials for Bedrock)
- `BEDROCK_MODEL_SMALL=eu.amazon.nova-lite-v1:0` and `BEDROCK_MODEL_MID=eu.anthropic.claude-haiku-5-5`
- `OPENROUTER_API_KEY=<your-key>` and `OPENROUTER_MODEL_LARGE=anthropic/claude-sonnet-5.5`
- Verified `PRICE_SMALL_IN/OUT`, `PRICE_MID_IN/OUT`, and `OPENROUTER_PRICE_LARGE_IN/OUT`

### 2. Start the Backend (Python 3.12+ with `uv`)

```bash
uv sync --project backend --locked
cd backend
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Run the backend test suite:

```bash
cd backend
uv run pytest -q
```

### 3. Start the Frontend (Node 20+)

```bash
cd frontend
npm ci
npm run dev          # http://localhost:5173
```

Type-check and build the frontend:

```bash
cd frontend
npx tsc --noEmit && npm run build
```

---

## Fixture Mode (Recorded Real Runs)

For offline demos and UI testing without live model calls, enable fixture mode in `frontend/.env.local` (or via environment variable):

```bash
VITE_FIXTURES=1 npm run dev
```

- When `VITE_FIXTURES=1` is active, the app shell displays a visible **"Demo fixtures"** badge and the chat header displays *"Demo fixtures — a recorded conversation, not a live one."*
- The chat replays real 18-turn runs captured from the UI (`frontend/src/api/fixtures/chat.ts`), including the three-column readiness graph, the Sonnet prescription, and the `first_dose` lesson + practice + fresh verification question:
  - **Path A (Terminology gap — French + Pascal → Java, passes fresh question → node moves to `Demonstrated` with `was: Terminology gap`):** `http://localhost:5173/?fixture=a` (or default `http://localhost:5173/` when `VITE_FIXTURES=1` is set) — replays `frontend/src/api/fixtures/chat_path_a.json`.
  - **Path B (Concept gap — self-rating 4/5 triggers `Self-rating differs`, passes practice but misses fresh question → node stays `Needs practice` honestly):** `http://localhost:5173/?fixture=b` (with `VITE_FIXTURES=1`) — replays `frontend/src/api/fixtures/chat_path_b.json`.

*(Note: The switches between fixtures and the live backend live exclusively in `frontend/src/api/client.ts` via `VITE_FIXTURES=1`.)*

---

## Credits

- **Demo course material:** *Informatik 1*, WS 2020/21, Prof. Helmut Seidl, Technical University of Munich (TUM) — 6-page excerpt (original slides 20, 22, 23, 28, 32, 33; MiniJava) used locally for demonstration purposes (`demo/README.md`).

---

## Team

Built at **HackaTUM 2026** by:
- **Aziz Chouria** — Ana orchestrator (`ana.py`) & prescription engine (`prescription.py`), frontend (`AnaChat.tsx`, `StudentFile.tsx`, three-column `ReadinessGraph.tsx`, `TermBridge.tsx`), accessibility, design system
- **Hamza** — Goal-first mentor (`mentor.py`) & blind `quiz_solver` verifier, course PDF analyzer (`courses.py`), course-first diagnostic & learning routes (`students.py`, `diagnostics.py`, `learning.py`), AI router (`llm.py`), shared contracts (`schemas.py`, `types.ts`, `CONTRACT.md`)
