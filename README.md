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

The main experience is **Ana**, a deterministic study-mentor orchestrator (`backend/app/ana.py`) paired with a two-column workspace (`frontend/src/screens/AnaChat.tsx`):

- **Left pane — Chat with Ana:** Guided conversation with quick-reply chips, multi-prerequisite confidence rating and PDF upload cards, inline readiness questions, and free-text support in the student's chosen explanation language (`en`, `de`, `fr`, `ar`).
- **Right pane — Live "Student file" board (`frontend/src/components/StudentFile.tsx`):** Updates from Ana's structured `ui_actions` as the session progresses—showing target prerequisites (`What to know first`), an interactive React Flow readiness graph (`Your readiness graph`), evidence-backed diagnostic findings (`What the checks show`), the ordered study plan (`Your plan`), and the interactive practice/reflection/reassessment module.

### Ana's 10-Stage Machine

```text
intake_goal → show_prerequisites → intake_background → request_material → check
  → language_followup → diagnosis → prescription → first_dose → done
```

1. **`intake_goal` & `show_prerequisites`:** The learner picks or types a target subject (e.g., *Java* or *Machine learning*). Ana calls the mentor worker (`POST /api/mentor`) to suggest 3–4 concrete prerequisite areas with reasons and multilingual PDF search terms.
2. **`intake_background`:** Collects prior programming languages, spoken languages, preferred explanation language (`de`, `en`, `fr`, `ar`), and a 1–5 confidence rating per prerequisite. When a Java learner knows **Pascal** and speaks **French**, Ana automatically activates the **French Pascal → German Java bridge** (`background="fr_pascal"`), placing *Programming fundamentals* first.
3. **`request_material`:** The learner can optionally attach course PDFs (up to **1,000 pages / 50 MiB** of selectable text for focused mentor uploads, or **20 pages / 8 MiB** for full course analysis) to any prerequisite, or skip directly to checks.
4. **`check` & `language_followup`:** Ana runs up to two prerequisite checks (`CHECKS_PER_SESSION = 2`), prioritizing prerequisites with an uploaded PDF first and lowest confidence next:
   - Standard checks test **foundation** (prerequisite skill in a familiar context) and **transfer** (applying it to a target-course task), followed by guided **practice** and a fresh **reassessment** if needed.
   - The **`fr_pascal` bridge** runs a 6-stage sequence (`foundation` in French/Pascal → `notation` in French testing Java `=` vs `:=`/`==` → `terminology` in French testing German *Zuweisung* → `transfer` in German/Java → `practice` → `reassessment`) to isolate concept, notation, and terminology evidence.
   - When a non-bridge check with an uploaded Java course PDF misses a German question, Ana triggers the course-first diagnostic follow-up (`/api/students/{sid}/diagnostic/...`) in French or English.
5. **`diagnosis`:** Maps graded answers into an evidence-backed finding (`terminology` [with optional `notation` detail], `concept`, `mixed`, or `not_sure_yet` when evidence is thin or the learner chose *"I don't know yet"*).
6. **`prescription`:** Calls `backend/app/prescription.py` on the `large` tier (Claude Sonnet 5.5 via OpenRouter) to write an individualized study plan from stored facts, validated in code for topological order, gap coverage, and verified term bridges, with automatic fallback (`Sonnet → retry with error → Haiku → Default order`) visibly labeled in the UI.
7. **`first_dose` & `done`:** Launches the interactive learning module (`practice` with 3 progressive hints → `reflect` → fresh `reassess`) when a course-diagnostic student module is active, or completes the readiness session.

The classic step-by-step course flow (`Onboarding → Upload → Analysis → Diagnostic → Priorities → Learn → Progress`) also remains accessible via URL hash routes (`#/onboarding`, `#/upload`, etc.).

---

## Deterministic Code vs. AI Roles

Code owns control flow, grading, state, validation, and persistence. LLMs are only called through `backend/app/llm.py` using tier assignments from `backend/app/model_config.py`.

### Deterministic Responsibilities (Python & TypeScript)

| Component | What Deterministic Code Owns |
|---|---|
| **Ana stage machine** (`backend/app/ana.py`) | Stage transitions (`STAGES`), chip parsing (`chip_command`), check queue prioritization (`check_queue`), `fr_pascal` bridge activation (`maybe_bridge`), finding aggregation (`mentor_finding`), template fallbacks (`draft_text`), and board snapshots (`board()`). |
| **Answer grading** (`backend/app/mentor.py`, `backend/app/diagnostics.py`, `backend/app/learning.py`) | Every check, diagnostic, practice, and reassessment answer is graded deterministically on the backend. Answer keys never leave the server; Ana never grades answers or reveals correctness during a check. |
| **PDF extraction & provenance** (`backend/app/courses.py`) | PyMuPDF text extraction, bottom-12% standalone slide-footer detection (`source_slide` vs. `pdf_page`), 35-word passage indexing, keyword/IDF selection of up to 24 passages for long PDFs (`select_passages`), acyclic dependency graph check (`TopologicalSorter`), and verbatim excerpt verification. |
| **Prescription validation** (`backend/app/prescription.py`) | `check_plan()` enforces sequential `1..N` numbering, known/unique `concept_id`s, inclusion of all prerequisites with findings, and topological `builds_on` ordering. `to_roadmap()` filters `term_bridge` pairs so only terms appearing in the check's question prompt or correct choice survive. |
| **Idempotency & persistence** (`backend/app/db.py`, `ana.py`, `students.py`, `learning.py`) | SQLite storage, `submission_id` + SHA-256 payload-hash deduplication (`409 submission_conflict` on mismatch), pending-turn checkpointing across `504 provider_timeout`, and per-call token/EUR cost ledger (`llm_calls`). |

### AI Roles & Tiers (`backend/app/model_config.py`)

| Role (`ROLE_TIER`) | Tier | Provider & Default Model (`.env.example`) | Session Budget (`BUDGET_EUR`) | Responsibility |
|---|---|---|---|---|
| `ana_chat` | `mid` | AWS Bedrock (`eu-central-1`) · `eu.anthropic.claude-haiku-5-5` | €0.03 (`DEFAULT_BUDGET_EUR`) | Rewrites Ana's stage template into warm, concise prose (≤3 sentences, ≤1 question) in the learner's explanation language and parses free-text replies into `AnaIntent`. |
| `readiness_mentor` | `mid` | AWS Bedrock (`eu-central-1`) · `eu.anthropic.claude-haiku-5-5` | €0.03 | Suggests 3–4 prerequisites with multilingual search terms (`MentorPlan`) and drafts 4- or 6-question readiness checks (`MentorCheckDraft` / `MentorBridgeDraft`). |
| `quiz_solver` | `mid` | AWS Bedrock (`eu-central-1`) · `eu.anthropic.claude-haiku-5-5` | €0.03 (`DEFAULT_BUDGET_EUR`) | **Blind verifier:** receives generated check questions and choices *without* the answer key and solves each independently (`QuizSolutions`) before a check can be saved. |
| `course_analyzer` | `mid` | AWS Bedrock (`eu-central-1`) · `eu.anthropic.claude-haiku-5-5` | €0.10 | Extracts course concepts, DE/EN/FR terminology, prerequisite edges, and passage IDs from indexed PDF pages (`AnalysisDraft` / `FocusedAnalysisDraft`). |
| `examiner` | `mid` | AWS Bedrock (`eu-central-1`) · `eu.anthropic.claude-haiku-5-5` | €0.10 | Classifies student reflection text (`accurate` / `check_rule` / `unclear`) to tailor the non-grading reflection acknowledgment in `backend/app/learning.py`. |
| `prescription` | `large` | OpenRouter · `anthropic/claude-sonnet-5.5` | €0.06 (hard cap with `worst_case_eur` pre-check) | Synthesizes the personalized study plan (`Plan`: `why_md`, `first_step_md`, `verify_md`, `term_bridge`, `builds_on`) from stored session facts. |
| `diagnosis_summary` | `large` | OpenRouter · `anthropic/claude-sonnet-5.5` | €0.03 (`DEFAULT_BUDGET_EUR`) | Reserved/planned role in `ROLE_TIER` and `AgentRole` (not invoked in active routes). |
| *(Fallback tier)* | `small` | AWS Bedrock (`eu-central-1`) · `eu.amazon.nova-lite-v1:0` | — | Last live fallback tier in `FALLBACK_TIER` (`large → mid → small`). Never falls back to mocks in normal mode. |

*(Legacy pack/Max roles `reader`, `diagnostician`, `max`, `guard`, and `brief` read their tiers from `modes/*.json` and route through the same `Router`.)*

---

## Quality Controls

1. **Blind Answer-Key Verification (`quiz_solver`):** When `readiness_mentor` drafts a check, `quiz_solver` solves every question from the prompt and choices (`A`, `B`, `C`) without seeing the draft key. Any disagreement or `"ambiguous"` solution triggers a fresh draft with simpler scenarios; if verification fails twice, the endpoint returns a recoverable `503 mentor_unavailable` rather than saving an unverified quiz.
2. **Code-Checked Study Plan (`prescription.py`):**
   - Forced JSON schema output validated by Pydantic (`extra="forbid"`) and `check_plan()`.
   - Fallback chain: **`large` (Sonnet) → 1 retry on `large` with `previous_error` feedback → `mid` (Haiku) → deterministic code-sorted `"Default order"`** (`plan_from_checks`).
   - `to_roadmap()` overwrites `goal` and item `label`s from stored state and strips any `term_bridge` entry unless both the German term and translated term appear in the check's recorded question prompts or correct choices.
   - The UI displays the provenance badge (`"Plan by Sonnet"`, `"Plan by Haiku (fallback)"`, or `"Default order"`).
3. **Evidence-Only Gap Diagnosis:** Selecting *"I don't know yet"* (`choice: null`) records the skill for practice (`not_sure`) without fabricating a conceptual or terminology gap. Course-first language findings require at least two recorded responses (`term` + follow-up, `practical` + follow-up).
4. **Verified PDF Citations:** The LLM only selects integer passage IDs from PyMuPDF-extracted chunks. The server resolves passage IDs to verbatim text, verifies that the normalized excerpt exists on `pdf_page`, and checks `source_slide` against the detected slide footer.
5. **Voice & Leak Guards:** `check_text()` enforces at most 3 sentences and at most 1 question mark per Ana turn. When the LLM is unreachable, Ana prefixes her deterministic stage template with a clear status notice and keeps all interactive chips, cards, and grading working.

---

## Cost & Measured Performance

- **Verified EUR Pricing:** `backend/app/llm.py` requires positive EUR-per-1M-token rates in `.env` before making paid calls (converted from AWS `eu-central-1` and OpenRouter list prices at the ECB reference rate of 27 Nov 2026: `1 EUR = 1.0957 USD`):
  - **`small` (Amazon Nova Lite, Bedrock):** `€0.0712` / 1M input tokens · `€0.2847` / 1M output tokens
  - **`mid` (Claude Haiku 5.5, Bedrock EU profile):** `€0.1004` / 1M input tokens · `€0.5020` / 1M output tokens
  - **`large` (Claude Sonnet 5.5, OpenRouter):** `€1.8253` / 1M input tokens · `€9.1266` / 1M output tokens
- **Per-Call Cost Ledger & Budgets:** Every call is logged to SQLite (`llm_calls`) with role, provider, model, token counts, EUR cost, latency (`ms`), and status (`ok`, `invalid_output`, `provider_error`), queryable at `GET /api/cost`. Sessions exceeding their role budget downgrade one tier (`large → mid → small`), and `prescription.py` pre-checks `worst_case_eur` against its €0.06 hard cap before dispatching a call.
- **Measured Run (Path A — French speaker, learned Pascal, goal Java):**
  - Reached the terminology/notation finding in **4 of 5 live runs**
  - **~14 s** to the first readiness question · **~45 s** total session time
  - **~€0.02** total LLM cost for a complete run including the `large`-tier Sonnet prescription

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
- The chat replays real runs captured from the UI (`frontend/src/api/fixtures/chat.ts`):
  - **Path A (Terminology / notation gap — French + Pascal → Java):** `http://localhost:5173/?fixture=a` (or default `http://localhost:5173/` when `VITE_FIXTURES=1` is set) — replays `frontend/src/api/fixtures/chat_path_a.json`.
  - **Path B (Concept gap):** `http://localhost:5173/?fixture=b` (with `VITE_FIXTURES=1`) — replays `frontend/src/api/fixtures/chat_path_b.json`.

*(Note: The switches between fixtures and the live backend live exclusively in `frontend/src/api/client.ts` via `VITE_FIXTURES=1`.)*

---

## Credits

- **Demo course material:** *Informatik 1*, WS 2020/21, Prof. Helmut Seidl, Technical University of Munich (TUM) — 6-page excerpt (original slides 20, 22, 23, 28, 32, 33; MiniJava) used locally for demonstration purposes (`demo/README.md`).

---

## Team

Built at **HackaTUM 2026** by:
- **Aziz Chouria** — Frontend, Ana chat & Student File experience, accessibility, design system
- **Hamza** — Backend architecture, AI router, course analyzer, goal-first mentor, diagnostics, shared contracts
