# EqualStart AI — System & Orchestrator Architecture

This document illustrates (a) the full-stack system architecture and multi-tier model routing, and (b) Ana's 10-stage deterministic state machine in `backend/app/ana.py`.

---

## (a) System Architecture

The frontend renders Ana's conversation on the left and the live **Student file** board on the right (including the three-column interactive `ReadinessGraph` with its evidence side panel). On the backend, `backend/app/ana.py` orchestrates existing FastAPI routes in-process over ASGI (`httpx.ASGITransport`) and prefetches the study-plan prescription (`backend/app/prescription.py`) in a background thread pool (`PLAN_POOL`) as soon as diagnosis finishes. Every LLM request flows through `backend/app/llm.py` and `backend/app/model_config.py`.

```mermaid
flowchart TB
    subgraph Client["Frontend (React + Vite + TypeScript)"]
        UI["AnaChat (Left: Chat, Chips, Cards, Questions, First Dose)<br/>StudentFile (Right: Prerequisites, 3-Column ReadinessGraph + Side Panel, Finding, Plan, Module)"]
        Classic["CourseJourney (#/onboarding .. #/progress)"]
        APIClient["frontend/src/api/client.ts<br/>(Single switch for VITE_FIXTURES=1)"]
        Fixtures["Recorded Real 18-Turn Runs<br/>chat_path_a.json (?fixture=a)<br/>chat_path_b.json (?fixture=b)"]
        IDB["Browser IndexedDB + localStorage<br/>(Local PDF page links, A11y prefs, board cache)"]
    end

    subgraph Backend["FastAPI Backend (backend/app/)"]
        Ana["Ana Orchestrator (ana.py)<br/>POST /api/chat · GET /api/chat/{id}<br/>Deterministic 10-Stage Machine + Background Plan Prefetch"]
        Prescription["Prescription Engine (prescription.py)<br/>check_plan() + bridge_for() + to_roadmap()<br/>Sonnet -> Retry -> Haiku -> Default order"]

        subgraph Workers["In-Process ASGI Workers (httpx.ASGITransport)"]
            Mentor["Goal-First Mentor (mentor.py)<br/>/api/mentor · /material · /check · /select · /answer<br/>Drafts checks (incl. practice & fresh reassessment) + blind quiz_solver"]
            Courses["Course Analyzer (courses.py)<br/>POST /api/courses · GET /api/courses/{id}<br/>PyMuPDF extraction, slide footers, 1000-page IDF search"]
            Students["Students & Diagnostics (students.py, diagnostics.py)<br/>/api/students · /diagnostic/next · /answer · /priorities<br/>Deterministic grading & DE/FR/EN follow-up"]
            Learning["Learning Loop (learning.py)<br/>/api/students/{sid}/module · /attempt · /reflection · /reassess<br/>3 progressive hints -> reflection -> fresh reassessment"]
        end

        Router["LLM Router & Cost Ledger (llm.py + model_config.py)<br/>Pydantic validation, schema enforcement, per-session EUR budgets"]
        SQLite[("SQLite (equalstart.db)<br/>ana_sessions · ana_plans · ana_requests · mentor_runs<br/>courses · course_students · course_modules · llm_calls")]
    end

    subgraph Providers["AI Providers (Fallback: large -> mid -> small, never mock)"]
        OR["OpenRouter (large tier only)<br/>anthropic/claude-sonnet-5.5<br/>Role: prescription (diagnosis_summary planned)"]
        BedrockMid["AWS Bedrock eu-central-1 (mid tier)<br/>eu.anthropic.claude-haiku-5-5<br/>Roles: ana_chat, readiness_mentor, quiz_solver, course_analyzer, examiner"]
        BedrockSmall["AWS Bedrock eu-central-1 (small tier fallback)<br/>eu.amazon.nova-lite-v1:0"]
    end

    UI --> APIClient
    Classic --> APIClient
    UI <--> IDB
    APIClient -. "VITE_FIXTURES=1" .-> Fixtures
    APIClient -- "POST /api/chat, GET /api/chat/{id}" --> Ana
    APIClient -- "Direct answer & PDF uploads<br/>(/api/mentor/{id}/answer, /api/courses, /api/students/...)" --> Workers

    Ana -- "In-process HTTP calls" --> Workers
    Ana -- "Prefetch at diagnosis / await at prescription" --> Prescription
    Ana -- "Role: ana_chat (voice & free-text intent)" --> Router
    Prescription -- "Role: prescription (once=True)" --> Router
    Mentor -- "Roles: readiness_mentor + quiz_solver" --> Router
    Courses -- "Role: course_analyzer" --> Router
    Learning -- "Role: examiner (reflection cue)" --> Router

    Ana <--> SQLite
    Workers <--> SQLite
    Prescription <--> SQLite
    Router --> SQLite

    Router -- "1. large tier" --> OR
    Router -- "2. mid tier" --> BedrockMid
    Router -- "3. small tier" --> BedrockSmall
    OR -. "Fallback on error / budget" .-> BedrockMid
    BedrockMid -. "Fallback on error / budget" .-> BedrockSmall
```

---

## (b) Ana's 10-Stage Deterministic State Machine

In `backend/app/ana.py`, code controls every state transition and decides which facts exist. The `ana_chat` model only turns free-text user messages into a validated `AnaIntent` (during the first four intake stages) and phrases Ana's short response (at most 3 sentences and 1 question mark) from the stage's deterministic draft template.

```mermaid
stateDiagram-v2
    [*] --> intake_goal: "POST /api/chat (open session)"

    intake_goal --> show_prerequisites: "set_goal (chip or intent)<br/>Calls POST /api/mentor (readiness_mentor)"

    show_prerequisites --> intake_goal: "change_goal"
    show_prerequisites --> intake_background: "continue ('Looks right')"

    state intake_background {
        [*] --> prior_languages
        prior_languages --> spoken_languages: "Pascal / Python / C / none"
        spoken_languages --> explanation_language: "DE / EN / FR / AR<br/>(If Java + Pascal + French: maybe_bridge()<br/>rebuilds plan with fr_pascal)"
        explanation_language --> confidence_all: "de / en / fr / ar"
        confidence_all --> [*]: "1-5 rating card across all prerequisites"
    }

    intake_background --> request_material: "All 4 background slots filled"

    request_material --> request_material: "pdf_uploaded or single skip"
    request_material --> check: "materials card submitted, skip_all, or continue<br/>Builds check_queue (up to 2 checks: PDF first, lowest confidence next)"

    check --> check: "answer_graded on diagnostic questions (foundation / transfer)<br/>(practice & reassessment held back in DOSE_QUESTIONS)"
    check --> language_followup: "Next mentor question is in LANGUAGE_PROBES (notation / terminology)<br/>OR non-bridge check missed a German question with a course_id"

    language_followup --> language_followup: "answer_graded on notation / terminology probe<br/>or course diagnostic follow-up (/api/students/{sid}/diagnostic/answer)"
    language_followup --> check: "More diagnostic questions in current check or next queued check"
    language_followup --> diagnosis: "All queued diagnostic checks & follow-ups resolved"

    check --> diagnosis: "All queued diagnostic checks resolved<br/>or no check could be built"

    diagnosis --> prescription: "continue ('See my plan')<br/>Emits update_graph (3-column RichGraph) + show_finding;<br/>start_plan() prefetches prescription in background PLAN_POOL"

    prescription --> first_dose: "continue ('Start step 1')<br/>when plan item 1 has practice + fresh reassessment waiting<br/>(or course student_id has a course concept priority)"

    state first_dose {
        [*] --> dose_practice: "Lesson + TermBridge + practice question"
        dose_practice --> dose_reassessment: "answer_graded on practice<br/>(Lesson hidden; unaided fresh question)"
        dose_reassessment --> [*]: "answer_graded on reassessment"
    }

    first_dose --> done: "Fresh question right -> node moves to Demonstrated (was: <gap>)<br/>Fresh question wrong/unsure -> node stays Needs practice honestly"

    done --> [*]
```

### Turn Pipeline & Fault Tolerance (`POST /api/chat`)

Every turn in `backend/app/ana.py` executes a 6-step pipeline protected by a per-session `asyncio.Lock`:

1. **Idempotency check:** Looks up `submission_id` in `ana_requests`. Identical `payload_hash` replays the stored JSON response; a different payload with the same `submission_id` returns `409 submission_conflict`.
2. **Input interpretation:** Structured events (`chip_selected`, `pdf_uploaded`, `answer_graded`) are mapped deterministically by `chip_command()`. Free-text messages in intake stages call `parse_intent()` (`ana_chat`, 20 s timeout); invalid JSON asks the learner to clarify, and an unreachable model sets `model_down=True`.
3. **Stage transition & worker execution:** `Machine.apply()` advances the state machine and calls internal worker routes (`/api/mentor`, `/api/courses`, `/api/students`, `/api/modules`) or awaits the prefetched `prescribe()` job (`ana_plans`).
4. **Pending-turn checkpoint:** The updated session state and `ui_actions` are saved to SQLite under `state["pending"]` *before* generating Ana's conversational message. If `write_message()` times out (`504 provider_timeout`), retrying with the same `submission_id` resumes directly at step 5 without re-running workers.
5. **Voice generation with template fallback:** `write_message()` asks `ana_chat` to phrase the deterministic `draft_text()` template using only stored `facts`. If the model is down or fails `check_text()` twice, Ana falls back to `draft_text()` prefixed with `"I'm having trouble reaching my model, here's what I can still do."`
6. **Commit & board snapshot:** Appends the user and Ana turns to `state["history"]`, clears `state["pending"]`, stores the final response in `ana_requests`, and exposes the full state + `board` snapshot (including `plan_ready`) via `GET /api/chat/{session_id}`.
