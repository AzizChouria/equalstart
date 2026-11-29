# EqualStart AI — Level 3 Engineering: Multi-Agent Verification, Structured Outputs, PDF Provenance & Accessibility

This document details how EqualStart AI implements advanced ("Level 3") engineering requirements across four pillars, verified against the codebase.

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
    Orchestrator -- "3. Synthesize study plan (large)" --> Prescriber["prescription<br/>(Claude Sonnet 5.5)"]
    Prescriber -- "check_plan() + to_roadmap()" --> Orchestrator
```

### Role Division & Verification Loops

1. **Orchestrator (`backend/app/ana.py` + `ana_chat` on `mid` tier):**
   - The Python `Machine` class owns the 10-stage state machine, invokes worker endpoints in-process via `httpx.ASGITransport`, and builds a restricted `facts` dictionary from SQLite state.
   - The `ana_chat` LLM role is never allowed to invent student facts, generate quiz questions, or grade answers. It only parses free-text replies into `AnaIntent` and rewrites the deterministic stage draft (`draft_text`) into warm prose in `en`, `de`, `fr`, or `ar`.

2. **Planner & Question Drafter (`backend/app/mentor.py` — `readiness_mentor` on `mid` tier):**
   - Suggests 3–4 distinct prerequisites (`MentorPlan`) with 6 multilingual search terms (2 English, 2 German, 2 French) per prerequisite.
   - Builds 4-stage checks (`foundation`, `transfer`, `practice`, `reassessment`) or 6-stage French Pascal → German Java bridge checks (`foundation`, `notation`, `terminology`, `transfer`, `practice`, `reassessment`).

3. **Blind Answer-Key Verifier (`backend/app/mentor.py` — `quiz_solver` on `mid` tier):**
   - LLMs can occasionally mislabel the correct choice when drafting multiple-choice math or code-tracing questions.
   - Before any AI-generated check is saved to SQLite (`mentor.py:387–412`), the backend strips the draft's `answer` keys and sends **only** `id`, `prompt`, and `choices` (`A`, `B`, `C`) to `quiz_solver`.
   - `quiz_solver` must independently compute the solution for every question and return `"A"`, `"B"`, `"C"`, or `"ambiguous"` (`QuizSolutions`).
   - A custom `verify()` callback compares `quiz_solver`'s solutions against the draft's expected labels. If they disagree on any question, `mentor.py` discards the draft and prompts `readiness_mentor` once more for simpler scenarios with verified labels. If no draft passes blind verification, `POST /api/mentor/{rid}/check` returns a retryable `503 mentor_unavailable` rather than serving a flawed question.

4. **Course Material Analyzer (`backend/app/courses.py` — `course_analyzer` on `mid` tier):**
   - Extracts explicit and inferred concepts, bilingual/trilingual terms (`de`, `en`, optional `fr`), prerequisite edges, and passage citations from PyMuPDF-indexed pages.

5. **Study Plan Prescriber (`backend/app/prescription.py` — `prescription` on `large` tier):**
   - Runs a single high-reasoning call on `large` (Claude Sonnet 5.5 via OpenRouter) using only stored diagnostic facts (`prescription_facts`).
   - Validated in code by `check_plan()` and post-filtered by `to_roadmap()`.
   - Executes a bounded resilience chain: **`large` (Sonnet) → 1 retry on `large` with `previous_error` included → `mid` (Haiku on Bedrock) → deterministic code-sorted `"Default order"`** (`plan_from_checks`), with a per-call timeout (`30 s`), total deadline (`75 s`), and worst-case budget pre-check (€0.06 hard cap).

6. **Reflection Examiner (`backend/app/learning.py` — `examiner` on `mid` tier):**
   - Classifies the learner's written reflection (`accurate`, `check_rule`, `unclear`) against the activity's rule to tailor the acknowledgment message without blocking progression or altering deterministic grading.

---

## 2. Structured Outputs & Deterministic Validation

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
| `check_plan` & `to_roadmap` | `backend/app/prescription.py` | `order` is `1..N` with no gaps; every `concept_id` is known and unique; **every prerequisite with a gap finding is present**; **topological `builds_on`** (each dependency must appear earlier in the plan); `term_bridge` pairs are kept only for non-German explanation languages on terminology/notation gaps where both terms appear verbatim (whole-word regex) in the check's question prompt or correct choice. |
| `check_text` | `backend/app/ana.py` | Ana's chat message has at most **3 sentences** and at most **1 question mark (`?`)**. |

On any `ValidationError` or `ValueError`, `Router.call()` logs the attempt with `status="invalid_output"` and token/EUR cost in SQLite, retries once on the current tier (or passes `previous_error` in `prescription.py`), and then falls back down the tier chain (`large → mid → small`).

---

## 3. Evidence Linked to Course PDF Pages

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
   - **In checks & diagnosis:** `mentor.py` attaches `source_evidence` (`PageEvidence`) from the matched taught concept to the generated check, and `ana.py:prescription_facts()` passes verified `pdf_refs` (`slide 23` or `page 2`) into `prescription.py`.
   - **In the browser (`frontend/src/lib/localPdf.ts` & `frontend/src/components/PageSource.tsx`):** When a learner uploads a PDF, the file blob is saved in browser IndexedDB (`equalstart-local-pdfs`) keyed by `course_id`. Every citation displays the document title, physical PDF page, original slide number, and verbatim blockquote excerpt, plus an **"Open PDF at page N (new tab)"** link (`blob:...#page=N`) that opens the uploaded PDF directly at the cited page.

---

## 4. Accessibility by Design

Accessibility is built into the core shell, components, and stylesheet (`frontend/src/components/A11yControls.tsx`, `frontend/src/lib/prefs.tsx`, `frontend/src/index.css`) so learners can adapt the interface without medical disclosure.

| Capability | Implementation in Code |
|---|---|
| **3-Step Text Size (`A` / `A+` / `A++`)** | `A11yControls.tsx` renders an accessible toggle group (`role="group" aria-label="Text size"`, `aria-pressed`) controlled by `PrefsProvider` (`frontend/src/lib/prefs.tsx`). Sets `document.documentElement.dataset.text` to `0` (`100%`), `1` (`118%`), or `2` (`136%`) in `frontend/src/index.css`, scaling all `rem`-based layouts and persisting in `localStorage` (`equalstart.a11y.v1`). |
| **High-Contrast Mode** | `A11yControls.tsx` provides a `role="switch" aria-checked={highContrast}` toggle with screen-reader state text. When active, `:root[data-contrast="high"]` in `frontend/src/index.css` replaces all canvas, surface, border, code-pane, and status colors with high-contrast black/white palettes and 2px solid borders. |
| **Keyboard Navigation & Focus Management** | `Shell.tsx` provides a `"Skip to main content"` link (`href="#main"`) that becomes visible on focus, and programmatically moves focus to `<main tabIndex={-1}>` on step transitions. `:focus-visible` applies a 3px solid outline (`var(--focus)`, or white on the dark header band). In `AnaChat.tsx`, `Enter` submits and `Shift+Enter` inserts a newline (checking `!e.nativeEvent.isComposing` for IME safety). Interactive controls enforce minimum 44px hit targets (`min-h-11 min-w-11`). |
| **Live Screen-Reader Announcements (`aria-live`)** | `PrefsProvider` (`frontend/src/lib/prefs.tsx`) mounts two dedicated live regions: `<div class="sr-only" role="status" aria-live="polite" aria-atomic="true">` for step changes and new Ana messages, and `<div class="sr-only" role="alert" aria-live="assertive" aria-atomic="true">` for errors. It clears and re-populates text after 50 ms so repeated announcements are still read aloud. In `AnaChat.tsx`, the message list uses `<ol aria-live="polite" aria-relevant="additions">`, and each bubble prefixes `"Ana: "` or `"You: "` in `.sr-only` text. |
| **Non-Color State Encoding** | Concept states in `ConceptGraph.tsx`, `ReadinessGraph.tsx`, `PrerequisiteCard.tsx`, and `FindingCard` (`StudentFile.tsx`) never rely on color alone: each state pairs its color token (`emerald` / `amber` / `gray`) with a distinct vector icon (`Icon.tsx`) and explicit text badge (`Demonstrated`, `Needs practice`, `Not assessed`, `Terminology · notation`, `Concept`). |
| **Low-Vision & Code Typography + Reduced Motion** | Uses self-hosted **Atkinson Hyperlegible Next** for body copy and **JetBrains Mono** with ligatures explicitly disabled (`font-variant-ligatures: none; font-feature-settings: "liga" 0, "calt" 0`) so multi-character operators like `==`, `!=`, and `:=` never merge into single glyphs when teaching syntax differences. `@media (prefers-reduced-motion: reduce)` disables animations and transitions. |
