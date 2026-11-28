# EqualStart AI — project brief for Claude Code

> **SCOPE CHANGED → COURSE-FIRST.** This top section is current. Everything under "SUPERSEDED (legacy)" is the old pack / Max / photo plan, kept for reference only. Do not delete the legacy code, mocks (`frontend/src/api/mocks/`), packs or tests; just don't build on them.

hackaTUM 2026. Two-person team. Targets: **Reply "AI on Campus"** and **IMC Charity** (same as before).

**Pitch:** "We recognize what you already know, teach the bridge you need, and verify that you learned it."

## Journey (course-first)
Upload one real course PDF → 4–6 concepts with page evidence → short diagnostic on 2–3 concepts with a language follow-up → dependency-ordered priorities → ONE learning module (explanation, example, exercise, progressive hints, feedback, retry) → reflection → fresh reassessment → saved progress.

## Demo course
TUM **"Informatik 1"**, WS 2020/21, Prof. Helmut Seidl. A 6-page excerpt of slides **20, 22, 23, 28, 32, 33** (variables/declaration, assignment, Java `=` vs Pascal `:=`, if/else, while loop). Slides use **MiniJava**: `readInt()` and `write()` are course helpers, not standard Java.
The excerpt's PDF pages are 1–6 but the slides print 20…33: **always DISPLAY `source_slide` when present, else `pdf_page`.**
Credit: "Slides: Informatik 1, WS 2020/21, Prof. Helmut Seidl, TUM — 6-page excerpt used for demo purposes."

## Demo paths (both must be showable)
- **A — Terminology/notation gap.** Student knows Pascal. Fails a German-worded question ("Zuweisung"), succeeds on the follow-up in French ("affectation") AND traces the loop correctly → `gap_type: terminology`. Module bridges Pascal `:=` → Java `=`, Pascal `<>` → Java `!=`, plus DE/FR/EN terms.
- **B — Concept gap.** Student still can't trace the loop after clearer wording → `gap_type: concept`. Module = step-by-step tracing practice with progressive hints.
- Never show "language gap" from a single translated answer; the UI shows the evidence (which responses) behind each finding.

## Ownership
- **Aziz:** `frontend/`, `CLAUDE.md`, `README.md`, `PLAYTEST.md`.
- **Hamza:** `backend/`, `AGENTS.md`, and the shared types in `backend/app/schemas.py` + `frontend/src/api/types.ts`.

## Rules
- **No edits to `backend/`, `schemas.py` or `types.ts`** from the frontend side. Course-first types come from Hamza's `frontend/src/api/course-types.ts` (branch `codex/backend-foundation`; `course-types.ts` is copied verbatim until that branch is merged). UI-only extras live in `frontend/src/api/extra-types.ts`.
- **No framework change** (React + Vite + TypeScript + Tailwind + `@xyflow/react` stays). **No new infrastructure.**
- **Answers stay on the backend.** Questions never contain answers or rubrics.
- **Never present fixtures as real analysis.** Fixtures live in `frontend/src/api/fixtures/` with the header `// FIXTURE — not real analysis`. The fixture/real switch lives ONLY in `frontend/src/api/client.ts` (`VITE_FIXTURES=1`), and while fixtures are active the app shell shows a visible "Demo fixtures" badge.
- `submission_id = crypto.randomUUID()` once per submit, REUSED on retry; disable submit buttons while pending. `correct: null` renders as "Couldn't evaluate — try rephrasing", never as wrong.
- Accessibility from the start: 3-step text size, high-contrast toggle, visible focus, labelled inputs, keyboard navigation, aria-live for loading/errors, never colour alone for state.
- Secrets only in `.env`. Small commits on short-lived branches; PR into `main`; nothing is pushed or merged without asking Aziz.
- Visual direction: clean light UI, indigo primary, emerald = demonstrated, amber = needs practice, gray = not assessed.

## Course API (base `/api`, JSON, errors `{error, message}`) — see CONTRACT.md on `codex/backend-foundation`
Implemented by the backend: `POST /courses` (multipart field `pdf`, ≤ 8 MiB / 20 pages; `?use_cached=true` resends the SAME file to reuse a saved analysis — no course id needed) and `GET /courses/{id}`. On `503 llm_unavailable` keep the file and offer "Try saved analysis"; `404 not_found` on that retry = nothing saved for that exact file. Everything below is typed but not implemented yet (use fixtures):
`POST /courses` (multipart pdf) · `GET /courses/{id}` · `POST /students` · `GET /students/{sid}` · `POST /students/{sid}/diagnostic/next` · `.../diagnostic/answer` · `GET .../priorities` · `POST .../module` · `GET /modules/{mid}` · `POST /modules/{mid}/attempt` · `.../reflection` · `.../reassess` · `GET /students/{sid}/progress`.
Shapes: `frontend/src/api/course-types.ts`.
Error statuses (course upload): 413 pdf_too_large · 422 pdf_invalid | pdf_no_text | pdf_encrypted · 503 llm_unavailable · 404 not_found. Later routes also use 409 invalid_phase | submission_conflict.

## Frontend layout
```
frontend/src/
  api/course-types.ts  shared course-first types (Hamza)
  api/extra-types.ts   UI-only extensions (e.g. French term)
  api/client.ts        the only place that switches fixtures vs real API
  api/fixtures/        FIXTURE — not real analysis
  api/types.ts, api/mocks/   LEGACY (old contract) — untouched
  components/ lib/ screens/   shell, step bar, Onboarding, Upload, Analysis (+ placeholders)
```

---

# SUPERSEDED (legacy) — old pack / Max / photo plan

> Kept verbatim below for reference. Milestones M1–M4, the owners table, the agents table and the demo loop are **SUPERSEDED** by the course-first scope above. `CONTRACT.md`, `schemas.py` and `types.ts` still describe the *old* contract until Hamza replaces them.


> ACTIVE DIRECTION (user-approved 28 November 2026): course-first readiness MVP.
> Upload one short Java-course PDF → analyze 4–6 concepts → diagnostic with language
> follow-up → priorities → one learning activity → reflection → fresh reassessment →
> saved progress. Keep React/Vite. Max/photo milestones and the PDF prohibition below
> are superseded historical instructions. Read AGENTS.md, the ACTIVE PLAN in ROADMAP.md
> and the course-first section of CONTRACT.md. Hamza owns backend and shared contracts;
> Aziz owns frontend. Import course types from src/api/types.ts or course-types.ts.
> POST /api/courses and GET /api/courses/{id} are implemented; later course routes
> are typed/planned, not implemented yet. Preserve the legacy code while integrating.

hackaTUM 2026 (27–29 Nov). Two-person team. Targets: **Reply "AI on Campus"** (Creativity 40 / Impact 20 / Technical 20 / Presentation 20; Level 2 = a juror can try *challenge → action → feedback → reflection → progress*; Level 3 bonus = adaptation, multi-agent, integration, structured outputs, lean AI) and **IMC Charity** (Technical / Impact reach+depth / Presentation).

**One sentence:** EqualStart finds the gap that is really holding a student back — from a photo of their wrong work or a quick readiness check — closes it in the course's language, and proves it by having the student teach "Max", a confused AI peer who has *their exact* misconception.

## Non-negotiables
- `CONTRACT.md`, `backend/app/schemas.py`, `frontend/src/api/types.ts` are **frozen**. Do not change shapes without the user explicitly saying so; if changed, update all three.
- Never send pack answers to the frontend. Never let an LLM reveal a final answer (guard).
- No new infra: no DynamoDB, S3 Vectors, RAG, Lambda, Step Functions, LangChain/LlamaIndex, no PDF parsing. Plain FastAPI + SQLite + JSON packs.
- Orchestration is a **plain-code state machine**; LLMs are called only inside agents.
- Every LLM call goes through `backend/app/llm.py` (router). Nothing else imports boto3/httpx for LLMs.
- `MOCK_LLM=1` must make the full loop work with zero LLM calls (use `demo_attempts` and canned replies). Keep it working at all times.
- Secrets only in `.env`. Never commit keys.

## Layout
```
backend/app/
  main.py          FastAPI app, routes from CONTRACT.md, CORS
  schemas.py       FROZEN contract
  state.py         phase machine + node colouring rules (CONTRACT.md)
  packs.py         load packs/*.json + modes/*.json, strip answers for PublicPack
  checker.py       deterministic answer checking (fractions.Fraction, tolerance) — no LLM
  llm.py           router: tier -> provider model, Bedrock Converse (tool-use for JSON) / OpenRouter / mock, cost log
  agents/
    reader.py        image -> TranscribedStep[]
    diagnostician.py steps + pack -> Diagnosis (root_node_id constrained to pack ids)
    max_peer.py      role-play misconception; mood confused/wavering/convinced
    examiner.py      Max transcript -> ExamResponse fields
    guard.py         detect leaked final answer in outgoing text
    brief.py         session -> 3-bullet EscalationBrief
  db.py            SQLite: sessions, events, mastery, llm_calls(cost)
  seed.py          simulated cohort for /insights (marks simulated=true)
frontend/src/
  api/types.ts     FROZEN contract
  api/client.ts    typed fetch wrappers + mock mode (VITE_MOCK=1)
  screens/         Start, Upload, Readiness, Diagnosis(confirm), Challenge, TeachMax, Proof, OrgView
  components/      GraphView (React Flow), MathText (KaTeX), AnswerInput (per answer_format), CostMeter, ModeSwitch
packs/  modes/
```

## Stack
Backend: Python 3.11+, FastAPI, Pydantic v2, uvicorn, boto3 (bedrock-runtime Converse API), httpx (OpenRouter), sqlite3.
Frontend: React + Vite + TypeScript, React Flow (`@xyflow/react`), KaTeX (`react-katex` or `katex`), Tailwind.
Deploy: one small EC2 instance; Nginx serves `frontend/dist` and proxies `/api` to uvicorn on :8000.

## Agents (prompts live in `backend/app/agents/prompts/*.md`)
| Agent | Tier (tum / charity) | Output | Notes |
|---|---|---|---|
| reader | mid / mid | `TranscribedStep[]` | Image in; transcribe ONLY, no judging. |
| diagnostician | large / mid | `Diagnosis` | Input: steps + compact pack (node ids, labels, misconception ids+signatures, edges). Find the **deepest prerequisite** that explains the first wrong step. `root_node_id` and `misconception_id` must be enums from the pack (pass them as JSON-schema enums in the tool spec). `explanation_md` must not contain the final answer. Return top-2 alternatives. Compute `backtrack_path` in **code** (shortest path target → root over reversed edges), not by the LLM. |
| max | small / small | reply, mood | Persona: a classmate who *sincerely* holds `misconception.signature`. ≤2 sentences, asks one question back, never lectures, never states the correct rule himself. Moves confused → wavering → convinced only when the student addresses the *specific* misconception (not generic praise). Uses the German term from `node.terms` naturally; `reply_native` = same reply in `learner_lang`. |
| examiner | large / mid | `fixed`, scores 0–3, evidence_quotes, terms_used_correctly, verdict_md | Judge only the student's messages. Evidence quotes must be verbatim substrings of student messages (verify in code; drop any that aren't). |
| guard | small / small | `{leaked: bool}` | First a cheap code check (does the text contain the normalised final answer?), LLM only if ambiguous. |
| brief | small / small | 3 bullets | Only on escalation. |

All structured outputs: Bedrock Converse `toolConfig` with one tool whose `inputSchema` = the Pydantic model's JSON schema, `toolChoice` forced. Validate with Pydantic; on failure retry once, then fall back (see CONTRACT.md rule 2).

## Router & cost (`llm.py`)
- `call(role, messages, mode, schema=None, image=None) -> (result, CallLog)`.
- Tier from `modes/<mode>.json["models"][role]`; model id + price from `.env` (`BEDROCK_MODEL_<TIER>`, `PRICE_<TIER>_IN/OUT` per 1M tokens).
- Provider order: `MOCK_LLM=1` → mock; else Bedrock; on Bedrock error/throttle → OpenRouter (log a warning; OpenRouter has only 15 EUR for the whole team).
- `max_tokens` per role from the mode file. System prompt + compact pack come first and are identical across calls (prompt-cache friendly; enable Bedrock prompt caching if the chosen model supports it).
- Log every call to `llm_calls(session_id, role, provider, model, in_tokens, out_tokens, eur, ms)`; `session_cost_eur` = sum.
- Budget: if `session_cost_eur > budget_eur_per_session` → downgrade every role one tier (large→mid→small) for the rest of the session.
- Frontend resizes photos to ≤1600 px long side before upload.

## Demo loop (must always work)
juror writes a wrong solution on paper → photo → graph animates backwards to root gap → "Is this your confusion?" → 2 micro-challenges (checked by code) → teach Max → Examiner: fixed → node turns green → student solves the original problem → Proof of Understanding card. Mode switch TUM ↔ charity live. Cost meter + "answers given away: 0" visible.

## Milestones (Sat → Sun)
- **M1 (~16:30)** photo/typed/demo attempt → correct Diagnosis for all 3 `demo_attempts` of linalg_tum. Frontend: all screens on mocks.
- **M2 (~20:30)** full loop end-to-end on real backend, graph animation, Max chat, Examiner, Proof card.
- **M3 (~00:00)** charity mode + pack, readiness entry, /insights (lecturer heatmap / volunteer briefs), cost meter, guard.
- **M4 (~02:30)** deployed on EC2, tested with 5 real people, backup video recorded.
- Cut order if late: org views → static mock; guard → code-only check; reply_native; readiness entry. Never cut: photo → backtrack → Max → green.

## Owners
- **Engine (teammate):** llm.py, agents, prompts, state.py, checker.py, db.py.
- **Experience (Aziz):** frontend, GraphView animation, OrgView, mode switch, deploy, linalg pack review, user tests, pitch.

## Testing
- `pytest backend/tests`: checker cases for every pack challenge; diagnostician on each `demo_attempt` must hit `expected_root_node` (run with real LLM manually, mock in CI).
- Before demo: run the 3 TUM sheets + 2 charity sheets end-to-end, twice.
