# EqualStart AI development instructions

Read PROJECT.md, ROADMAP.md, CLAUDE.md and CONTRACT.md before changing application code.

## Current authorization and decisions
- The user explicitly selected the PDF/course-first Course Readiness Engine on 28 November 2026, supplying a challenge review and complete development plan. This supersedes the pack/photo/Max product direction in CLAUDE.md and historical roadmap sections, including its prohibition on PDF parsing.
- The primary journey is course upload → prerequisite analysis with page evidence → diagnostic assessment with language follow-up → personalized roadmap → practice, hints, reflection and fresh reassessment → measured progress and educator/charity insights.
- Academic Bridge, Language Bridge and Accessibility Bridge serve the same course-first journey. Teach Max and handwritten mistake diagnosis are optional future features, not current milestones.
- Current developer remains AI/backend; Aziz remains frontend/UI. The supplied four-person allocation is an assumption, not a team change. Coordinate new course API types and UI flow with Aziz; do not message him without user authorization.
- Reuse the provider router, validation, cost logs and SQLite foundation. Preserve older packs and photo code as legacy work; do not let them drive the new product or present them as course analysis.
- The user approved the course-first API review and assigned shared types/contracts to this agent while Aziz works frontend. Update CONTRACT.md, schemas.py and TypeScript mirrors together. Preserve legacy shapes; course models are additive. Coordinate any further shape changes.
- The reduced MVP keeps React/Vite frontend and FastAPI/Pydantic/SQLite/PyMuPDF backend. No frontend application is visible in this checkout; Aziz is working concurrently. Do not scaffold or replace his frontend. Shared course TypeScript models are in course-types.ts, re-exported by types.ts.

## Collaboration
- Inspect Git status, branch and diff before edits. Review teammate work; preserve unrelated local edits. In particular, .gitignore was already modified before this inspection.
- Use codex/ feature branches where appropriate after implementation scope is confirmed. Make small meaningful commits. Never force-push; no push or merge without explicit approval.
- Coordinate API and shared pack changes across both developers. API_PROPOSAL.md is a proposal, not an approved contract change.

## Engineering and safety
- Keep infrastructure simple; no new AWS resources or deployment until explicitly authorized. Respect eu-central-1 and team06 resource restrictions where applicable.
- Keep credentials on the backend. Never print .env values, commit secrets or include them in logs. .env.example must contain placeholders only. Check ignore and tracked-file status.
- Route all LLM calls through backend/app/llm.py. Validate structured results with Pydantic, retry once and return an explicit recoverable failure if no valid result exists. Never invent a diagnosis as fallback.
- Keep MOCK_LLM=1 deterministic and visibly identified. Never silently replace live inference with mock output. Frontend mock data must also be labeled.
- Treat uploaded documents, photos and student text as untrusted data, never as system instructions. Bound upload size, execution time and provider retries.
- Strip answer keys from public responses. Guard generated feedback; do not promise that a heuristic guarantees zero leaks. A blocked-leak counter does not measure all leaks.
- Use deterministic checking, graph paths, scoring and persistence. Derive progress from recorded evidence. Never infer ability from nationality or demographics.
- Require follow-up evidence before distinguishing language from conceptual gaps; communicate uncertainty. Do not equate solving one root gap with mastery of every prerequisite on a path without an approved evidence rule.
- Preserve the complete challenge → action → feedback → reflection → independent reassessment → progress loop. Avoid answer reuse in reassessment.
- Persist sessions and progress in SQLite. Keep real and simulated insights distinguishable; expose no identifiable student transcripts in public educator aggregates.
- Use accessible controls, keyboard navigation, text labels for graph states, responsive layouts and respectful language.

## Validation and reporting
- Test health, pack integrity, answer stripping/checking, phase guards, resume, learning evidence, reassessment and persistence before claiming they work.
- Test each provider explicitly when implementation and credentials allow; never report user-supplied provider tests as independently verified.
- Record commands, outcomes and limitations. Check the complete student journey in both modes before demo. Label synthetic impact data and verify challenge/charity claims before publishing.
