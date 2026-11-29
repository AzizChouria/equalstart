# EqualStart AI — Level 3 Engineering: Multi-Agent Verification, Structured Outputs, PDF Provenance, Interactive Readiness Graph & First Dose

This document details how EqualStart AI implements advanced ("Level 3") engineering requirements across five pillars, verified against the codebase.

---

## 1. Multi-Agent Design: Deterministic Orchestrator + Specialized Workers + Blind Verifier

Rather than relying on a single monolithic prompt or an unconstrained conversational agent, EqualStart AI separates **orchestration**, **content generation**, **independent verification**, and **study-plan synthesis** across specialized agent roles configured in `backend/app/model_config.py`.

```mermaid
flowchart LR
    Student["Student Input<br/>(Chip, Answer, PDF, Free Text)"] --> Orchestrator["Deterministic Orchestrator (ana.py)<br/>Stage Machine & Fact Store"]
    Orchestrator -- "Free-text intent &<br/>stage message (mid)" --> AnaVoice["ana_chat<br/>(Claude Haiku 5.5)"]
    Orchestrator -- "1. Plan & draft check (mid)" --> Mentor["readiness_mentor<br/>(Claude Haiku 5.5)"]
    Mentor -- "Questions + choices ONLY<br/>(answer key stripped)" --> Verifier["quiz_solver (Blind Verifier)<br/>(Claude Haiku 5.5, mid)"]
    Verifier -- "Disagreement -> regenerate<br/>Agreement -> save check" --> Mentor
    Orchestrator -- "2. Analyze uploaded PDF (mid)" --> Analyzer["course_analyzer<br/>(Claude Haiku 5.5)"]
    Orchestrator -- "3. Background prefetch at diagnosis<br/>& study plan synthesis (large)" --> Prescriber["prescription<br/>(Claude Sonnet 5.5)"]
    Prescriber -- "check_plan() + bridge_for() + to_roadmap()" --> Orchestrator
```

### Role Division & Verification Loops

1. **Orchestrator (`backend/app/ana.py` + `ana_chat` on `mid` tier):**
   - The Python `Machine` class owns the 10-stage state machine, invokes worker endpoints in-process via `httpx.ASGITransport`, and builds a restricted `facts` dictionary from SQLite state.
   - The `ana_chat` LLM role is never allowed to invent student facts, generate quiz questions, or grade answers. It only parses free-text replies into `AnaIntent` and rewrites the deterministic stage draft (`draft_text`) into warm prose in `en`, `de`, `fr`, or `ar`.

2. **Planner & Question Drafter (`backend/app/mentor.py` — `readiness_mentor` on `mid` tier):**
   - Suggests 3–4 distinct prerequisites (`MentorPlan`) with 6 multilingual search terms (2 English, 2 German, 2 French) per prerequisite.
   - Builds 4-stage checks (`foundation`, `transfer`, `practice`, `reassessment`) or 6-stage French Pascal → German Java bridge checks (`foundation`, `notation`, `terminology`, `transfer`, `practice`, `reassessment`), plus a short bridge `lesson`.
   - During the initial `check` and `language_followup` stages, `ana.py` asks only the diagnostic questions and holds back `practice` and `reassessment` (`DOSE_QUESTIONS`) on the server for the `first_dose` stage.

3. **Blind Answer-Key Verifier (`backend/app/mentor.py` — `quiz_solver` on `mid` tier):**
   - LLMs can occasionally mislabel the correct choice when drafting multiple-choice math or code-tracing questions.
   - Before any AI-generated check is saved to SQLite (`mentor.py:387–412`), the backend strips the draft's `answer` keys from all 4 or 6 questions (including the `practice` and `reassessment` questions held back for `first_dose`) and sends **only** `id`, `prompt`, and `choices` (`A`, `B`, `C`) to `quiz_solver`.
   - `quiz_solver` must independently compute the solution for every question and return `"A"`, `"B"`, `"C"`, or `"ambiguous"` (`QuizSolutions`).
   - A custom `verify()` callback compares `quiz_solver`'s solutions against the draft's expected labels. If they disagree on any question, `mentor.py` discards the draft and prompts `readiness_mentor` once more for simpler scenarios with verified labels. If no draft passes blind verification, `POST /api/mentor/{rid}/check` returns a retryable `503 mentor_unavailable` rather than serving a flawed question.

4. **Course Material Analyzer (`backend/app/courses.py` — `course_analyzer` on `mid` tier):**
   - Extracts explicit and inferred concepts, bilingual/trilingual terms (`de`, `en`, optional `fr`), prerequisite edges, and passage citations from PyMuPDF-indexed pages.

5. **Study Plan Prescriber (`backend/app/prescription.py` — `prescription` on `large` tier, prefetched at `diagnosis`):**
   - As soon as Ana enters the `diagnosis` stage, `Machine.start_plan()` dispatches `prescribe()` in a background `ThreadPoolExecutor` (`PLAN_POOL`), persisting the finished plan to the `ana_plans` SQLite table and exposing `board.plan_ready` on `GET /api/chat/{id}`.
   - Runs a single high-reasoning call on `large` (Claude Sonnet 5.5 via OpenRouter) using only stored diagnostic facts (`prescription_facts`).
   - Validated in code by `check_plan()` and post-filtered by `bridge_for()` and `to_roadmap()`.
   - Executes a bounded resilience chain: **`large` (Sonnet) → 1 retry on `large` with `previous_error` included → `mid` (Haiku on Bedrock) → deterministic code-sorted `"Default order"`** (`plan_from_checks`), with a per-call timeout (`30 s`), total deadline (`75 s`), and worst-case budget pre-check (€0.06 hard cap).

6. **Reflection Examiner (`backend/app/learning.py` — `examiner` on `mid` tier):**
   - Classifies the learner's written reflection (`accurate`, `check_rule`, `unclear`) against the activity's rule to tailor the acknowledgment message without blocking progression or altering deterministic grading.

---

## 2. The First Dose (`first_dose`) & Accurate Fresh-Question Verification

EqualStart AI closes the complete **diagnosis → study plan → lesson → practice → unaided fresh verification → updated readiness graph** loop inside Ana's chat and Student File board (`backend/app/ana.py:685–748`, `frontend/src/screens/AnaChat.tsx:108–125`):

1. **Holding Back `practice` and `reassessment` (`DOSE_QUESTIONS`):**
   - When `POST /api/mentor/{id}/check` builds a prerequisite check, `readiness_mentor` drafts (and `quiz_solver` blind-verifies) the full coherent set of questions on the same skill, including `lesson`, `practice`, and `reassessment`, using fresh variable names, values, and operations across questions (`mentor.py:336`).
   - During `check` and `language_followup`, `ana.py:ask_check_question()` stops as soon as `question["id"] in ("practice", "reassessment")`. Those two questions remain unseen on the server until the learner finishes the diagnosis and study plan.
2. **Lesson + Guided Practice (`phase: "practice"`):**
   - At `prescription`, if plan item 1 (`items[0]`) is a checked prerequisite whose `practice` question is waiting (`dose_index(state) is not None`), Ana renders the **`Start step 1`** chip. (If plan item 1 was already demonstrated or not checked yet, Ana omits the chip so there is never a dead button and explains why no lesson is needed.)
   - Clicking **`Start step 1`** enters `first_dose` and sends `show_question` with `phase: "practice"` and `lesson: { topic, text_md, term_bridge }`.
   - `MentorQuestionCard` (`AnaChat.tsx`) renders the **Lesson** and the plan item's **Term bridge** table (`TermBridge.tsx`, e.g., `Zuweisung ↔ affectation`) directly above the **Practice** question.
   - The student's practice answer is graded deterministically by `POST /api/mentor/{id}/answer`. Ana reports honestly whether the practice answer was right, not right yet, or *"I don't know yet"*—and never updates the readiness graph from practice alone.
3. **Unaided Fresh Unseen Question (`phase: "reassessment"`):**
   - Immediately after practice is graded, Ana presents the `reassessment` question with `phase: "reassessment"` and **without** `lesson` (hiding both the lesson text and the term bridge so the student answers unaided).
   - **How the fresh question relates to the check:** It is unseen by the student and uses new variable names, values, and wording to test applying the same skill in a realistic target-course problem, **but it is written and blind-verified by `quiz_solver` when the check is built (`POST /api/mentor/{id}/check`), not generated on the fly after the student's mistake.**
4. **Honest Outcome & Graph History (`done`):**
   - **On pass (`dose["passed"] is True`):** The prerequisite node on the readiness graph transitions from `Needs practice` to **`Demonstrated`** (`state: "demonstrated"`, `gap: None`), records `history: { "was": dose["was"], "detail": dose["detail"] }` (displayed on the node as e.g. `"was: Terminology gap"` and on `FindingCard` as *"Since then: Programming fundamentals was demonstrated in a fresh question after the lesson"*), clears `rating_differs`, and Ana quotes the student's exact winning answer in one sentence.
   - **On fail or *"I don't know yet"* (`dose["passed"] is False`):** Even if the student answered the practice question correctly, failing the fresh question leaves the node in **`Needs practice`** with its gap badge intact and `history: None`. Ana states plainly that the fresh answer was not right (never congratulating or calling it a success) and gives the next concrete step from the plan.

---

## 3. Three-Column Interactive Readiness Graph (`frontend/src/components/ReadinessGraph.tsx`)

On Ana's right-hand **Student file** board, `ReadinessGraph.tsx` and `ana.py:graph()` replace static node diagrams with an accessible, evidence-rich three-column graph:

1. **Three-Column Flow (`What you bring → Prerequisites → Goal`):**
   - **Column 1 — `What you bring`:** Displays the student's prior programming languages (e.g., `Pascal`) and spoken languages (e.g., `Français`, `Deutsch`) from `graph.bring`.
   - **Column 2 — `Prerequisites`:** Renders each prerequisite as a native `<button type="button">` with full accessible labels (`nodeLabel()`, `aria-expanded`).
   - **Column 3 — `Goal`:** Displays the target subject (e.g., `Java`) and checked count (`"2 of 3 prerequisites checked"`).
   - A `ResizeObserver`-driven `<svg aria-hidden="true">` layer draws smooth cubic Bezier curves connecting `What you bring` → each `Prerequisite` button → `Goal`.
2. **Rich Per-Node Signals (Never Color Alone):**
   - **State icon + text label:** `Demonstrated` (emerald + check icon), `Needs practice` (amber + alert icon), or `Not assessed` (gray + help icon).
   - **Gap badge (`GapBadge`):** Pill badge with info icon (`Terminology`, `Terminology · notation`, `Concept`, `Mixed`, or `Not sure yet`).
   - **Exact check counts (never invented percentages):** Displays `"3 of 4 answers right"` (`answers_right` / `answers_total`), computed strictly over the initial diagnostic check questions (`initial = [e for e in evidence if e["question_id"] not in DOSE_QUESTIONS]`).
   - **`"Self-rating differs"` (`rating_differs`):** Automatically flagged with an alert icon when the student's pre-check confidence rating contradicts the check result (`confidence >= 4` on a prerequisite with a `terminology`, `concept`, or `mixed` gap, or `confidence <= 2` on a prerequisite that was `demonstrated`).
   - **Learning history (`historyText`):** When a prerequisite moves to `Demonstrated` by passing `first_dose`'s fresh question, the node displays `"was: Terminology gap"` (or `"was: Notation gap"` / `"was: Concept gap"` / `"was: Not sure yet"`).
3. **Interactive Evidence & Plan Side Panel (`Panel`):**
   - Clicking or pressing `Enter` on any prerequisite button opens a focus-managed `<aside tabIndex={-1}>` side panel (closing on `Escape` or the `Close` button and returning focus to the trigger button).
   - The side panel displays:
     - The state, `GapBadge`, plain-English explanation of what the gap means, check answer counts, self-confidence rating (noting if it differed from the check), and any post-lesson `was: ...` history.
     - **`What this is based on` (`node.evidence`):** An ordered list of every graded question for that prerequisite—including `"Practice after the lesson"` and `"Fresh question after the lesson"` after `first_dose`—showing the question prompt (tagged with `lang={e.language}`), the student's exact answer, and the graded result (`Right`, `Not right`, `You said you did not know yet`). The server strips `correct_choice` before sending `evidence` to the board so answer keys never leak.
     - **`From your PDF` (`node.pdfRefs`):** All cited slides or PDF pages (`slide 23`, `page 2`) for that prerequisite.
     - **`In your plan: step N` (`planItem`):** Embeds that prerequisite's prescription card (`why_md`, `First:`, `How Ana checks it:`, `TermBridge`, and `Builds on:`).

---

## 4. Structured Outputs & Deterministic Validation

Every LLM call in EqualStart AI requires a Pydantic model (`result_type`) and enforces structured output at both the **provider boundary** and the **application boundary** (`backend/app/llm.py`).

### Provider-Level Schema Enforcement
- **AWS Bedrock (`small` and `mid` tiers):** `Router._request()` wraps the target JSON schema in a Converse API `toolConfig` specification (`name="submit_result"`) and forces tool selection via `toolChoice={"tool": {"name": "submit_result"}}`. For Claude 5.x models (`NO_TEMPERATURE` in `model_config.py`), `temperature` is automatically omitted so calls never fail parameter validation.
- **OpenRouter (`large` tier):** `openrouter_schema()` recursively transforms the Pydantic JSON schema into a strict OpenRouter schema (`additionalProperties: False` and full `required` lists on every object node) and passes `response_format={"type": "json_schema", "json_schema": {"name": "result", "strict": True, ...}}` with `provider={"require_parameters": True}`.

### Application-Level Pydantic & Domain Invariants
After parsing the provider response with `result_type.model_validate` / `model_validate_json` (using `ConfigDict(extra="forbid")` on course, Ana, and prescription schemas), `Router.call()` runs domain-specific `validate` callbacks:

| Validator | File | Invariants Enforced in Code |
|---|---|---|
| `validate_analysis` & `resolve_evidence` | `backend/app/courses.py` | Unique concept IDs; valid edge endpoints; **acyclic dependency graph** via `graphlib.TopologicalSorter`; explicit concepts must cite at least one passage ID; cited passage IDs must exist, match `source_slide`, and appear as normalized substrings on `pdf_page`. |
| `validate_plan` | `backend/app/mentor.py` | 3–4 distinct, non-empty prerequisite names; non-empty `search_terms` on every prerequisite; mandatory `"Programming fundamentals"` entry when `background="fr_pascal"`; syllabus concept IDs must exist in the verified target syllabus. |
| `validate` & `verify` | `backend/app/mentor.py` | All 4 or 6 required question stages present (`MentorCheckDraft.normalize_questions`); distinct question prompts and 3 distinct choices (`A`, `B`, `C`) per question; exact match with independent `quiz_solver` solutions. |
| `check_plan`, `short_term`, `bridge_for` & `to_roadmap` | `backend/app/prescription.py` | `order` is `1..N` with no gaps; every `concept_id` is known and unique; **every prerequisite with a gap finding is present**; **topological `builds_on`** (each dependency must appear earlier in the plan); `term_bridge` pairs are kept only for non-German explanation languages on terminology/notation gaps, shortened to ≤3-word terms (`short_term()` extracting the headword from `gloss` if needed), where `de` appears verbatim (whole-word regex) in the check's question prompts/correct choices and `explanation` appears there or in the check's `lesson`. |
| `check_text` | `backend/app/ana.py` | Ana's chat message has at most **3 sentences** and at most **1 question mark (`?`)**. |

On any `ValidationError` or `ValueError`, `Router.call()` logs the attempt with `status="invalid_output"` and token/EUR cost in SQLite, retries once on the current tier (or passes `previous_error` in `prescription.py`), and then falls back down the tier chain (`large → mid → small`).

---

## 5. Evidence Linked to Course PDF Pages

EqualStart AI treats uploaded course documents as untrusted source data and guarantees that every page or slide citation shown to a student corresponds to real text in their PDF.

### Page & Original Slide Provenance (`backend/app/courses.py`)
1. **PyMuPDF Extraction & Slide Footer Detection (`extract_pdf`):**
   - Extracts selectable text per page and inspects the bottom 12% clip rectangle (`pymupdf.Rect(0, page.rect.height * 0.88, page.rect.width, page.rect.height)`).
   - If the footer is a standalone integer (`[1-9]\d{0,4}`), it is recorded as `source_slide` alongside the 1-based physical `pdf_page` (e.g., in the 6-page TUM *Informatik 1* demo excerpt, physical pages `1..6` map to original lecture slides `20, 22, 23, 28, 32, 33`). Unrecognized footers remain `null` and are never guessed.
2. **Indexed Passage Resolution (`index_evidence` & `resolve_evidence`):**
   - Each page's text is segmented into 35-word passages (`id = 1, 2, ...`).
   - The LLM never writes free-text citations or page numbers; it outputs integer passage IDs (`evidence: list[int]`).
   - Python resolves each ID back to its exact `{"pdf_page", "source_slide", "excerpt"}` record and verifies that `normalize(evidence.excerpt)` is a substring of `normalize(page["text"])`.
3. **Long-PDF Retrieval Up to 1,000 Pages (`select_passages`):**
   - When a learner uploads a full textbook or lecture deck (up to **1,000 pages / 50 MiB**) for a prerequisite in the mentor/Ana flow, `courses.py` tokenizes all passages and scores them against the prerequisite's multilingual `search_terms` (EN/DE/FR) using inverse-document-frequency weights (`(2 if word in core else 0.5) * (1 + log((N + 1) / (df + 1)))`).
   - Up to 24 highest-scoring passages (at most 3 per page) are sent to `course_analyzer` in a single model call, while preserving their original physical `pdf_page` and `source_slide` numbers (`analyzed_pages`).
4. **End-to-End Citation Rendering & Local PDF Deep-Linking:**
   - **In checks, graph nodes & diagnosis:** `mentor.py` attaches `source_evidence` (`PageEvidence`) from the matched taught concept to the generated check; `ana.py:check_evidence()` attaches `pdf_refs` to each readiness-graph node (shown in the node's side panel under `From your PDF:`) and passes them into `prescription.py`.
   - **In the browser (`frontend/src/lib/localPdf.ts` & `frontend/src/components/PageSource.tsx`):** When a learner uploads a PDF, the file blob is saved in browser IndexedDB (`equalstart-local-pdfs`) keyed by `course_id`. Every citation displays the document title, physical PDF page, original slide number, and verbatim blockquote excerpt, plus an **"Open PDF at page N (new tab)"** link (`blob:...#page=N`) that opens the uploaded PDF directly at the cited page.

---

## 6. Accessibility by Design

Accessibility is built into the core shell, components, and stylesheet (`frontend/src/components/A11yControls.tsx`, `frontend/src/lib/prefs.tsx`, `frontend/src/index.css`) so learners can adapt the interface without medical disclosure.

| Capability | Implementation in Code |
|---|---|
| **3-Step Text Size (`A` / `A+` / `A++`)** | `A11yControls.tsx` renders an accessible toggle group (`role="group" aria-label="Text size"`, `aria-pressed`) controlled by `PrefsProvider` (`frontend/src/lib/prefs.tsx`). Sets `document.documentElement.dataset.text` to `0` (`100%`), `1` (`118%`), or `2` (`136%`) in `frontend/src/index.css`, scaling all `rem`-based layouts and persisting in `localStorage` (`equalstart.a11y.v1`). |
| **High-Contrast Mode** | `A11yControls.tsx` provides a `role="switch" aria-checked={highContrast}` toggle with screen-reader state text. When active, `:root[data-contrast="high"]` in `frontend/src/index.css` replaces all canvas, surface, border, code-pane, and status colors with high-contrast black/white palettes and 2px solid borders. |
| **Keyboard Navigation & Focus Management** | `Shell.tsx` provides a `"Skip to main content"` link (`href="#main"`) that becomes visible on focus, and programmatically moves focus to `<main tabIndex={-1}>` on step transitions. In `ReadinessGraph.tsx`, every prerequisite is a native `<button>` with `aria-expanded`; selecting one moves focus into the `<aside tabIndex={-1}>` detail panel, and pressing `Escape` or clicking `Close` restores focus back to that prerequisite button. `:focus-visible` applies a 3px solid outline (`var(--focus)`, or white on the dark header band). In `AnaChat.tsx`, `Enter` submits and `Shift+Enter` inserts a newline (checking `!e.nativeEvent.isComposing` for IME safety). Interactive controls enforce minimum 44px hit targets (`min-h-11 min-w-11`). |
| **Live Screen-Reader Announcements (`aria-live`)** | `PrefsProvider` (`frontend/src/lib/prefs.tsx`) mounts two dedicated live regions: `<div class="sr-only" role="status" aria-live="polite" aria-atomic="true">` for step changes and new Ana messages, and `<div class="sr-only" role="alert" aria-live="assertive" aria-atomic="true">` for errors. It clears and re-populates text after 50 ms so repeated announcements are still read aloud. In `AnaChat.tsx`, the message list uses `<ol aria-live="polite" aria-relevant="additions">`, and each bubble prefixes `"Ana: "` or `"You: "` in `.sr-only` text. |
| **Non-Color State Encoding** | Concept states in `ReadinessGraph.tsx`, `ConceptGraph.tsx`, `PrerequisiteCard.tsx`, and `FindingCard` (`StudentFile.tsx`) never rely on color alone: each state pairs its color token (`emerald` / `amber` / `gray`) with a distinct vector icon (`Icon.tsx`), explicit text badge (`Demonstrated`, `Needs practice`, `Not assessed`, `Terminology · notation`, `Concept`), answer counts (`3 of 4 answers right`), and `"Self-rating differs"`. |
| **Low-Vision & Code Typography + Reduced Motion** | Uses self-hosted **Atkinson Hyperlegible Next** for body copy and **JetBrains Mono** with ligatures explicitly disabled (`font-variant-ligatures: none; font-feature-settings: "liga" 0, "calt" 0`) so multi-character operators like `==`, `!=`, and `:=` never merge into single glyphs when teaching syntax differences. `@media (prefers-reduced-motion: reduce)` disables animations and transitions. |
