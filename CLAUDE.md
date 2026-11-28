# EqualStart — project brief for Claude Code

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
