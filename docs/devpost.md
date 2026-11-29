# EqualStart AI

> **We recognize what you already know, teach the bridge you need, and verify that you learned it.**

---

## Inspiration

Every October, thousands of first-year students arrive at university courses like **TUM Informatik 1** — taught in **German** using **Java** — carrying real programming and mathematical knowledge they learned in another language or notation. Consider a student educated in French who learned algorithmic thinking in **Pascal**: they already understand loop invariants, variable state, and control flow, yet on day one they face `=` vs. `==` instead of `:=` and `=`, `while` instead of `tant que`, and German exam terms like *Schleifenbedingung*, *Zuweisung*, and *Gleichheitsoperator*.

Standard diagnostic quizzes treat every wrong answer to a German Java question as a conceptual failure and send the student back to basic tutorials. That wastes what they already know, demoralizes capable students from non-traditional or international backgrounds, and confuses a **terminology or notation barrier** with a **conceptual gap**. We built **EqualStart AI** so a campus mentor can tell the difference — and prove it with evidence.

---

## What it does

**EqualStart AI** centers on **Ana**, an evidence-driven study mentor paired with a live **Student file** board:

1. **Goal & Background Intake (`intake_goal → show_prerequisites → intake_background → request_material`)**
   - The student enters their target course (e.g. *Java* or *Machine learning*). Ana maps the core prerequisite skills and asks what the student already brings: prior programming languages (e.g. *Pascal*), spoken languages (e.g. *French*), preferred explanation language (`en`, `fr`, or `de`, which also localizes the chat interface), and self-confidence (`1–5`) per prerequisite.
   - Students can optionally add one course PDF per prerequisite (selectable text, up to 50 MiB and 1,000 pages each). PyMuPDF extracts the text and the model only picks passage IDs (up to 24); the server checks that each cited excerpt exists word for word on its page before showing it, cites the printed slide number when there is one, and can highlight the passage on the rendered slide.

2. **Hypothesis-Driven Check (`check` / `language_followup`)**
   - For each prerequisite, Ana runs a targeted diagnostic check that separates **foundation**, **target notation** (e.g. Java syntax with French wording via the `fr_pascal` bridge), **course terminology** (in German, announced once beforehand so a language switch is never a surprise), and **target-course transfer**.
   - After every graded answer, Ana updates a live working hypothesis on the board (**Ana's notes**, explicitly badged as *not graded*) and can reorder the remaining verified questions in the check pool (`POST /api/mentor/{id}/next`) to test her hypothesis.

3. **AI-Read Open Question (Never Graded)**
   - Once the graded multiple-choice probes for a prerequisite are locked in, Ana asks one optional open question (*"How did you get your answer?"*).
   - An AI reader extracts whether the student's reasoning demonstrates the underlying concept, notes any misconception, and quotes an exact substring of the student's own words. Because open text is interpreted by a model, it is **never graded**: it can only **support** or **soften** confidence in the deterministic grading after all checks conclude.

4. **Checked Sonnet Diagnosis (`diagnosis`)**
   - Deterministic code computes the finding (`terminology`, `concept`, `mixed`, `none`, or `not_sure`) and updates the three-column **Readiness Graph** (*What you bring → Prerequisites → Goal*), complete with gap badges, answer counts, a `"Self-rating differs"` indicator when confidence disagrees with evidence, and an interactive side panel citing every question and PDF slide.
   - Claude Sonnet 5.5 (`diagnosis_summary`) explains the finding in the student's chosen language. Every bullet in *What you showed* and *What is missing* must cite a graded answer ID (`ref`), and deterministic code appends the student's actual stored answer and checks for contradictions against the grading.

5. **Verified Study Prescription (`prescription`)**
   - Prefetched in the background while the student reviews the diagnosis, one large-tier call (Claude Sonnet 5.5, with retry and fallback to Claude Haiku 5.5 or deterministic topological order) builds an ordered study plan tailored to the student's evidence, complete with a first concrete step, verification criteria, and a 3-column **Term Bridge** (*Concept · Your term · Course term*).

6. **First Dose & Fresh Unseen Reassessment (`first_dose → done`)**
   - Right inside the conversation, Ana delivers the **first dose** for the top gap item: a short bridge lesson with its term table, a practice question, and a **fresh unseen question** (`reassessment`) written with different values and wording when the check was generated.
   - Code grades the fresh question. Only a correct answer moves the prerequisite node on the graph to **`Demonstrated`** (preserving `"was: Terminology gap"` in its history); an incorrect answer keeps the node at **`Needs practice`** honestly.

---

## How we built it

- **Deterministic Stage Machine + Multi-Agent Workers**:
  - **Backend**: FastAPI, Pydantic v2, SQLite, and PyMuPDF (`fitz`). `AnaOrchestrator` (`backend/app/ana.py`) manages a 10-stage state machine (`intake_goal`, `show_prerequisites`, `intake_background`, `request_material`, `check`, `language_followup`, `diagnosis`, `prescription`, `first_dose`, `done`) with idempotent `submission_id` deduplication, 504 timeout checkpointing, and full `BoardSnapshot` recovery on reload.
  - **Frontend**: React 19, TypeScript, Vite, and Tailwind CSS v4, featuring a split-screen layout (Ana chat on the left, live Student file board on the right) engineered to fit a `1366×768` laptop viewport without page jumps.
- **Tiered Multi-Provider Model Router (`backend/app/model_config.py`, `backend/app/llm.py`)**:
  - **`mid` tier (Claude Haiku 5.5 on AWS Bedrock `eu-central-1`)**: runs `readiness_mentor` (prerequisite and check generation), `course_analyzer` (PDF concept extraction), `ana_chat` (chat phrasing, intent extraction, live hypothesis notes, open-answer reading), and `quiz_solver` (first-pass blind answer verification).
  - **`large` tier (Claude Sonnet 5.5 via OpenRouter)**: runs `diagnosis_summary` (€0.04/session cap), `prescription` (€0.06/session cap), and the `quiz_solver` tiebreaker.
  - **`small` tier (Amazon Nova Lite on AWS Bedrock)**: last-resort fallback for standard roles (`large → mid → small`), never silent mocks.
- **Blind Quiz Verifier (`quiz_solver`) — Haiku + Sonnet Tiebreak, Never Nova**:
  - Before any AI-generated check is saved, `quiz_solver` receives **only** the question prompts and choices — never the draft answer keys, explanations, or lesson.
  - It must compute the result first, write a brief explanation in the question's language, and copy the exact text of the winning choice (or flag `__ambiguous__`).
  - Verification runs inside the router validation hook (`ROLE_ATTEMPTS["quiz_solver"] = 1`, `ROLE_FALLBACK["quiz_solver"] = {"mid": "large"}`): if Haiku disagrees with any draft key, the router escalates **upward** to Sonnet for a single tiebreaking vote and **never** downgrades to Nova Lite, even over budget. If both models disagree with the draft key, the draft is rejected and regenerated (up to 3 attempts) with solver feedback.
- **Forced JSON, Code Validation & Deterministic Grading**:
  - Every LLM call uses forced structured JSON tool schemas validated by strict Pydantic models (`extra="forbid"`).
  - Code — never an LLM — grades every student answer, strips answer keys from public responses, enforces topological prerequisite ordering, verifies that term bridges only reference terms present in the check questions, and checks that diagnosis points never contradict graded outcomes.

---

## Challenges we ran into

1. **Verifier letting wrong or ambiguous answer keys through**:
   - *Challenge*: Early on, retrying `quiz_solver` on the same model or allowing standard downward fallback (`mid → small`) risked letting a weaker model validate a flawed key. In addition, checking solver agreement *after* `router.call()` returned meant a valid JSON response containing a solver disagreement did not trigger the router's tiebreaker chain.
   - *Fix*: We gave `quiz_solver` its own upward fallback rule (`mid → large`, never `small`, exempt from budget downgrades) with `1` attempt per tier, moved the agreement assertion inside the `verify()` callback passed to `router.call()`, and required full-text choice matching (plus `__ambiguous__` detection) rather than index guessing.

2. **Language mixing and formality drift across French, German, and English**:
   - *Challenge*: When testing a French-speaking student on German terminology for a Java course, free-form LLM generation occasionally mixed languages mid-message, switched to German without warning, used formal pronouns (`vous` / `Sie`), or appended extra unprompted questions at the end of a turn.
   - *Fix*: We moved check framing, chip labels, and fallback messages into deterministic localized templates (`backend/app/ana_text.py` and `frontend/src/lib/i18n.tsx` for `en`, `fr`, and `de`), added a one-time notice (`german_note`) before the first German terminology probe, passed `?language=` explicitly when building checks, and constrained model prompts to informal `tu`/`du` with no trailing questions.

3. **Live hypothesis notes and open-answer readings leaking verdicts or answers**:
   - *Challenge*: While a check was still in progress, Ana's live hypothesis card on the board could accidentally reveal whether the previous answer was right or wrong (e.g. *"You got the notation question right"*) or mention an upcoming answer key. Likewise, showing whether an open-answer reading matched the graded finding before all checks finished could give away the grade.
   - *Fix*: We stripped unasked question prompts and choices from the hypothesis input (passing only what each waiting probe tests), added a deterministic `neutral(text, secrets, language)` filter (`backend/app/ana.py`) that only lets a note through if it is one short, tentative sentence (EN/FR/DE) with no verdict word (`VERDICT`) and no answer-key string from the check, and deferred the open-reading alignment badge (`supports` / `softens`) until all graded checks are complete.

---

## Accomplishments that we're proud of

- **Measured cost and speed**: A complete live run on `main` — goal intake, the second prerequisite's check built and blind-verified live, Ana's notes, the open-answer reading, the Sonnet diagnosis, the Sonnet study plan, and the first dose with its fresh question — cost **€0.039, €0.040 and €0.056** in the three complete runs we logged (`llm_calls`, the stored prewarmed check for Programming fundamentals reused; budget caps per role: €0.04 diagnosis, €0.06 plan). So we say **about €0.04, between €0.04 and €0.06**. With the first check prewarmed, the first question appears **~0.1 s** after the student skips the PDF step (the check was built and verified once, then reused); in a scripted run with no thinking time, goal to diagnosis took **~36 s**.
- **Tested**: **235 automated backend tests** pass on `main` (`pytest`), covering among others the stage machine, deterministic grading, idempotent retries and provider-failure fallbacks. The frontend is type-checked and built with `npm run build`, and we ran our written QA checklist on `main`.
- **Consistent diagnostic accuracy on real course material**: On our primary benchmark **Path A** (French speaker with Pascal background entering TUM Informatik 1 Java: foundation right, Java notation right, German terminology wrong, loop trace right), **15 of 16 live Path A runs** since the verifier change (#18) reached the **terminology finding**. The one failure was a check the solver rejected, after which Ana honestly reported no gap instead of inventing one. Runs that reuse the prewarmed check are **not** counted here: they replay one stored check, so they say nothing about how reliably a new check is generated.
- **Honest verification loop**: We don't assume a student mastered a concept just because they read an explanation — and we don't mark a node **`Demonstrated`** unless they pass a **fresh unseen question** graded by code.

---

## What's next for EqualStart AI

- **Broader curriculum bridge packs**: Expanding beyond French/Pascal → German/Java to cover Python/MATLAB → Linear Algebra, Calculus, and introductory Machine Learning courses.
- **Privacy-preserving lecturer & charity insights**: Aggregate cohort readiness views that show educators where incoming classes face terminology vs. conceptual bottlenecks without exposing identifiable student transcripts.
- **Deeper slide-grounded practice**: Linking every study-plan step directly to highlighted passages and interactive code traces from the student's uploaded lecture slides.

---

## Partner Challenge Alignment

### Reply — "AI on Campus"
EqualStart AI turns university syllabi and lecture slides (demonstrated on TUM *Informatik 1*) into an interactive, trustworthy campus tutor at **about €0.04 per student session** (€0.04–0.06 measured). Rather than wrapping a course PDF in an unconstrained chatbot, our multi-agent architecture separates orchestration (`AnaOrchestrator`), extraction (`course_analyzer` with page/slide citations and visual slide highlights), assessment generation (`readiness_mentor`), blind verification (`quiz_solver` with Haiku + Sonnet tiebreak), and large-tier reasoning (`diagnosis_summary` and `prescription` on Sonnet 5.5) under strict deterministic code guardrails.

### IMC — "Positive Social Impact"
First-generation, international, and exchange students often drop out of gateway STEM courses not from a lack of ability, but because their prior education used different terminology, notation, or instruction languages. EqualStart AI never infers ability from nationality or demographics: it gathers direct evidence to separate language and notation gaps from conceptual gaps, bridges the student's native terminology (`EN`/`FR`/`DE`) to the target course vocabulary, and builds accessibility into every screen (`A`/`A+`/`A++` text scaling, WCAG AA + high-contrast mode, full keyboard navigation, and `aria-live` screen-reader announcements).
