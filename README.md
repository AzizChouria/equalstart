# EqualStart AI

> We recognize what you already know, teach the bridge you need, and verify that you learned it.

Upload one real course PDF. EqualStart extracts the concepts (with page evidence), runs a short diagnostic that separates a *terminology/notation* gap from a *concept* gap, orders what to learn by dependency, teaches one module with progressive hints, and verifies it with a fresh reassessment.

## Run it

**Frontend** (Node 20+):

```bash
cd frontend
npm ci
npm run dev          # http://localhost:5173
```

| Env var (`frontend/.env.local`) | Effect |
|---|---|
| `VITE_API_URL` | Backend base URL (default: same origin, `/api`) |
| `VITE_FIXTURES=1` | Use canned fixtures instead of the backend; the app shows a "Demo fixtures" badge |

**Backend:** owned by Hamza — see `backend/README.md` (`uv sync --project backend --locked`, then `uv run uvicorn app.main:app --port 8000` from `backend/`). Live course analysis needs the provider prices configured in `.env`; without them upload returns `503 llm_unavailable`. Upload limits: 8 MiB, 20 pages.

Checks: `cd frontend && npx tsc --noEmit && npm run build`.

## Demo

Course: TUM "Informatik 1" excerpt (slides 20, 22, 23, 28, 32, 33; MiniJava).

1. Onboarding — background, programming languages (e.g. Pascal), spoken languages, explanation language.
2. Upload the 6-page PDF. Create it from the full course PDF with `cd backend && uv run python -m app.prepare_demo <folien-all.pdf> ../demo/java_course_excerpt.pdf` (the PDF is git-ignored; do not redistribute it).
3. Analysis — concepts with slide evidence, terms table, dependency graph.
4. Diagnostic → Priorities → Learn → Reflection → Fresh reassessment → Progress.
   - **Path A:** the learner misses the German "Zuweisung" question, correctly traces an assignment, then recognizes French "affectation". The module bridges Pascal `:=` to Java `=`.
   - **Path B:** the learner recognizes the German term but misses both assignment traces, including the follow-up. The module gives step-by-step practice with variable updates.
5. If live upload fails, select **Load previously analyzed results** with the same PDF. This requires a prior successful analysis in the backend's database.

## Functional / Simulated / Fixture

| Part | Status |
|---|---|
| Onboarding, keyboard navigation, browser zoom, and system contrast preferences | Functional |
| PDF upload UI + error handling | Functional against the real API. **Fixture** with `VITE_FIXTURES=1` |
| Course analysis screen (concepts, terms, graph) | Functional (renders whatever the API returns); **Fixture** data with `VITE_FIXTURES=1` |
| Diagnostic, priorities, learning module, reflection, reassessment, progress | Functional against the real API for the Java demo. Both paths passed browser checks. |
| `frontend/src/api/mocks/`, `packs/`, Max | Legacy (old plan), not used by the course-first flow |

Fixtures are never real analysis. While active, the shell shows a "Demo fixtures" badge.

## Docs
- `CLAUDE.md` contains the project brief. `PLAYTEST.md` contains the learner test plan and log. `CONTRACT.md` documents the active course API and the legacy API.

## Credits
Slides: Informatik 1, WS 2020/21, Prof. Helmut Seidl, TUM — 6-page excerpt used for demo purposes.
