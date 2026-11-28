# EqualStart AI — Master Project Context

> Current product decision (28 November 2026): the user explicitly selected the course-first development plan. Section 21 and the ACTIVE PLAN in ROADMAP.md supersede conflicting historical pack/photo/Max decisions. The original context below is preserved.

## 1. Your role

Act as our senior full-stack engineer, AI engineer, software architect and hackathon development partner.

We are two developers participating in HackaTUM 2026. Help us build an innovative, technically strong, visually impressive and fully functional MVP within the limited hackathon timeframe.

Prioritize working functionality, simplicity, social impact, user experience and presentation quality. Avoid unnecessary abstractions and overengineering.

## 2. Project identity

**Project name:** EqualStart AI

**Slogan:** Different backgrounds. Equal opportunities.

**GitHub repository:** https://github.com/AzizChouria/equalstart

**Product:** An AI-powered Course Readiness Engine that helps university students overcome educational, linguistic and academic background inequalities.

We are targeting two hackathon challenges:

- Reply — AI on Campus
- IMC — Technology for positive social impact

We want one coherent product addressing both challenges.

## 3. Personal motivation and problem statement

The idea is inspired by the real experience of one of our founders, who moved from Tunisia to Germany to study Computer Science.

During high school, he received very limited programming education, consisting mainly of a few Pascal lessons. At university, he encountered students who already had extensive programming experience.

Additionally, studying technical subjects in German created another barrier. Sometimes he understood a mathematical or computer science concept in French but could not recognize its German terminology.

This meant that students attending the same course and taking the same examinations did not necessarily start from the same academic position.

Some students needed to invest significantly more effort simply to reach the starting level of their peers.

Universities provide equal access to courses, but students do not necessarily have equal readiness to succeed in those courses.

EqualStart AI aims to solve this problem.

## 4. Product vision

Build an intelligent platform that analyzes university course materials, understands the knowledge required to follow a course, assesses a student's existing knowledge and creates a personalized learning journey to close individual gaps.

Unlike generic AI tutors, EqualStart AI should understand the relationship between:

- Course requirements
- Academic prerequisites
- Existing student knowledge
- Technical vocabulary
- Language barriers
- Learning progress
- Individual accessibility needs

The platform must distinguish between a student who does not understand a concept and a student who understands it but does not recognize its terminology in the teaching language.

Do not infer academic ability from nationality, ethnicity or other demographic characteristics. Assess actual knowledge through student interactions.

## 5. Target users

Primary users:

- University students
- International students
- First-generation university students
- Students from disadvantaged educational backgrounds
- Students transitioning between educational systems
- Students with accessibility needs

Secondary users:

- University educators
- Academic support organizations
- Nonprofit educational organizations
- University integration programs

## 6. Core user journey

### Stage 1 — Course upload

Allow students or educators to upload a university course PDF, syllabus or lecture material.

Extract text from the document and use AI to identify:

- Course title
- Main topics
- Learning objectives
- Explicit prerequisites
- Inferred prerequisites
- Important technical vocabulary
- Relationships between concepts
- Estimated concept difficulty

Whenever possible, provide source page references or supporting excerpts.

Clearly distinguish explicit requirements from AI-inferred requirements.

### Stage 2 — Course knowledge graph

Generate an interactive visual knowledge graph representing the course's concepts and their dependencies.

Students should understand:

- What they are expected to know
- Which concepts depend on other concepts
- Which topics they already understand
- Which topics require improvement
- Which concepts should be learned first

Use meaningful visual states for mastered, partially mastered, unassessed and missing knowledge.

### Stage 3 — Intelligent diagnostic assessment

Generate diagnostic questions based on the actual course prerequisites.

The assessment should evaluate conceptual understanding, practical application and technical vocabulary.

If a student fails a question, ask an appropriate follow-up question, potentially using simpler wording or another supported language.

Example:

A student cannot explain the German term Eigenwert.

The system asks whether the student understands the equivalent concept, eigenvalue, or valeur propre.

If the student demonstrates understanding, classify the issue as a terminology or language gap rather than a conceptual knowledge gap.

Do not classify a student based on a single ambiguous answer. Use follow-up evidence and communicate uncertainty.

### Stage 4 — Personalized readiness report

Generate an individual report containing:

- Overall estimated course readiness
- Concept mastery levels
- Missing prerequisites
- Language-related gaps
- Strengths
- Recommended learning priorities
- Estimated preparation effort

Readiness scores must be based on actual assessment results, not randomly generated percentages.

### Stage 5 — Personalized learning roadmap

Generate a prioritized learning path based on prerequisite dependencies and the student's diagnostic results.

The student should not have to relearn concepts they have already mastered.

Each learning module should contain:

- Learning objective
- Simple explanation
- Relevant examples
- Interactive exercises
- Progressive hints
- Feedback
- Reflection question
- Independent reassessment

### Stage 6 — Adaptive AI learning

Create an interactive learning experience rather than a generic chatbot.

The system should adapt explanations and exercise difficulty according to student performance.

If the student struggles:

- Simplify the explanation.
- Provide a relevant example.
- Offer progressive hints.
- Ask the student to explain their reasoning.
- Encourage independent problem-solving.

Avoid immediately revealing the complete answer.

If the student demonstrates understanding, increase difficulty or unlock the next concept.

### Stage 7 — Reflection and reassessment

After a learning activity, ask the student to reflect on what they learned and explain the concept in their own words.

Generate a new independent assessment question to verify whether learning actually occurred.

Update the student's mastery level and readiness report based on the reassessment.

The complete learning loop must be functional:

Challenge → Student action → Feedback → Reflection → Reassessment → Progress

### Stage 8 — Progress dashboard

Show students:

- Initial readiness
- Current readiness
- Completed learning modules
- Remaining knowledge gaps
- Mastered concepts
- Learning progress over time
- Recommended next action

Progress should be persisted and calculated from real interactions.

### Stage 9 — Educator and social impact dashboard

Provide an educator dashboard showing aggregated, anonymized information such as:

- Common missing prerequisites
- Frequent terminology barriers
- Course readiness distribution
- Learning improvement
- Number of students supported
- Concepts requiring additional teaching attention

Use actual application data.

Clearly label any synthetic demonstration data. Do not present fabricated social impact statistics as real measurements.

## 7. Accessibility and inclusion

Accessibility is an important part of the product, not an optional decoration.

Implement practical features where feasible:

- Adjustable text size
- High-contrast mode
- Keyboard navigation
- Text-to-speech
- Simplified explanations
- Multilingual technical vocabulary
- Accessible form controls
- Responsive design

Avoid stigmatizing language. The platform should empower students rather than label them as weak or incapable.

## 8. Hackathon requirements

### Reply — AI on Campus

Our understanding of the challenge requirements:

Mandatory Level 1:

Identify a real university problem and explain its relevance.

Mandatory Level 2:

Implement a complete learning loop involving a challenge, student action, feedback, reflection and measurable progress.

Advanced features:

- Personalized learning
- Adaptive difficulty
- Intelligent feedback
- AI-supported educational experiences

Judging criteria discussed:

- Creativity and innovation: 40%
- Impact: 20%
- Technical implementation: 20%
- Presentation: 20%

Our application must demonstrate a real end-to-end learning experience, not just a chatbot or PDF summarizer.

### IMC — Positive social impact

Our solution should address educational inequality and improve access to academic success.

Judging criteria discussed:

- Social impact: 10 points
- Technical implementation: 10 points
- Presentation: 10 points

We may nominate an eligible educational nonprofit if required by the challenge.

Potential organizations previously discussed include Kiron and Codam, but their eligibility has not been verified.

Do not claim that any charity is eligible or affiliated with our project without verification.

The official challenge documents should take precedence over this summary if available.

## 9. Competitive differentiation

EqualStart AI is not:

- A generic ChatGPT interface
- A PDF summarizer
- A standard quiz generator
- A conventional online learning platform
- A simple translation application

Our innovation is the combination of:

- Course-specific prerequisite intelligence
- Interactive knowledge graphs
- Diagnostic reasoning
- Knowledge gap versus language gap detection
- Dependency-aware personalized learning
- Adaptive exercises
- Measurable readiness improvement
- Educational inclusion

The central technical and presentation differentiator is the AI Course Readiness Engine.

## 10. Technical architecture

The following is our proposed architecture. Inspect the existing repository before implementing anything and preserve compatible work already completed by either teammate.

### Frontend

- Next.js
- TypeScript
- Tailwind CSS
- shadcn/ui
- Lucide React
- React Flow (@xyflow/react)
- Recharts

### Backend

- Python 3.12
- FastAPI
- Pydantic
- Uvicorn
- PyMuPDF for PDF extraction
- boto3 for AWS Bedrock
- OpenAI Python SDK for OpenRouter
- python-dotenv

### Database

Use SQLite for the MVP unless the existing repository already contains a suitable database.

Suggested entities:

- Students
- Courses
- Concepts
- Concept dependencies
- Assessments
- Assessment responses
- Student mastery
- Learning modules
- Learning sessions
- Progress history

Keep the data model simple.

### AI providers

We have successfully configured and tested two AI providers.

AWS Bedrock:

- AWS profile: hackatum
- AWS region: eu-central-1
- Tested model: eu.amazon.nova-lite-v1:0
- AWS authentication verified using STS.
- Actual model inference successfully tested.
- Initial simple inference latency: 510 ms.

OpenRouter:

- Sponsored API key received from Reply.
- Tested model: openai/gpt-6.1-terra
- Base URL: https://openrouter.ai/api/v1
- Actual inference successfully tested.

Other models returned by the sponsored OpenRouter API:

- anthropic/claude-haiku-5.5
- anthropic/claude-sonnet-5.5
- openai/gpt-6-luna
- deepseek/deepseek-v4.1-flash

These additional models have not been tested.

The previously attempted openai/gpt-4o-mini model was blocked by the sponsor's guardrails.

Use the two verified models initially. Avoid unnecessary multi-model complexity.

Proposed allocation:

- AWS Bedrock: document analysis, prerequisite extraction and routine generation.
- OpenRouter: complex diagnostic reasoning, personalized roadmaps and adaptive learning.

This allocation can be adjusted based on actual testing.

Use structured AI outputs validated through Pydantic whenever appropriate.

Handle malformed outputs, API errors, timeouts and unavailable models gracefully.

## 11. Environment configuration

The developer's Windows laptop has:

- Python 3.12.10
- Node.js 24.15.0
- npm 11.12.1
- npx 11.12.1
- Git 2.45.1
- AWS CLI
- Codex CLI

AWS and OpenRouter connectivity have already been verified.

A local .env configuration exists with the following variable names:

AWS_PROFILE=hackatum
AWS_REGION=eu-central-1
BEDROCK_MODEL_ID=eu.amazon.nova-lite-v1:0
OPENROUTER_API_KEY=private
OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
OPENROUTER_MODEL=openai/gpt-6.1-terra

Never print, expose, commit or transmit credentials unnecessarily.

Keep all provider credentials on the backend.

Create a safe .env.example containing placeholders only.

Verify that .env files are ignored and are not tracked by Git.

AWS resources must respect the hackathon team's permissions, region and team06 naming restrictions where applicable.

AWS access is temporary and expected to expire after the event. Do not assume permanent access.

## 12. UI/UX design direction

Build a polished, modern educational SaaS application.

The design should feel professional, trustworthy, inclusive and innovative.

Suggested visual direction:

- Clean light interface
- Indigo or deep blue primary color
- Teal or emerald for learning progress
- Amber for concepts requiring attention
- Clear typography
- Generous whitespace
- Subtle animations
- Consistent spacing
- Accessible contrast
- Interactive visualizations

Avoid excessive gradients, decorative effects and unnecessary visual clutter.

Suggested application pages:

- Landing page
- Student onboarding
- Course upload
- Course analysis
- Knowledge graph
- Diagnostic assessment
- Readiness report
- Personalized roadmap
- Interactive learning session
- Progress dashboard
- Educator dashboard

Prioritize a coherent navigation structure and a smooth end-to-end demonstration.

## 13. Implementation priorities

### P0 — Essential working MVP

- Repository and application foundation
- Frontend and backend connectivity
- Real PDF upload and extraction
- AI prerequisite analysis
- Interactive concept graph
- Diagnostic assessment
- Knowledge versus language gap detection
- Personalized roadmap
- Complete adaptive learning loop
- Independent reassessment
- Persistent progress

### P1 — Competitive improvements

- Educator dashboard
- Accessibility features
- Multilingual vocabulary
- Improved visualizations
- Better AI explanations
- Error handling
- Loading states
- Responsive UI
- Demonstration course

### P2 — Stretch goals

- Multiple courses
- Advanced analytics
- Additional AI models
- More sophisticated adaptation
- Additional integrations
- Deployment improvements

Do not prioritize stretch goals over a fully working MVP.

## 14. Team collaboration

We are two developers working in the same GitHub repository.

A proposed division of responsibilities is:

Developer 1:

- Backend
- AI integrations
- PDF processing
- Readiness engine
- Assessment logic
- Database and API

Developer 2:

- Frontend
- UI/UX
- Knowledge graph
- Student experience
- Educator dashboard

This division is provisional. Ask us to confirm it after inspecting the repository.

Collaboration rules:

- Never overwrite existing teammate work without reviewing it.
- Inspect the current branch and Git status before making changes.
- Use separate feature branches where appropriate.
- Agree on API contracts before implementing dependent features.
- Make small, meaningful commits.
- Avoid destructive Git commands.
- Do not force-push.
- Do not push or merge without explicit approval.
- Communicate changes affecting the other developer.
- Keep shared project documentation updated.

## 15. Testing requirements

Test the real application throughout development.

Prioritize:

- Backend health check
- AWS Bedrock integration
- OpenRouter integration
- PDF upload and extraction
- Structured AI response validation
- Diagnostic assessment
- Knowledge gap classification
- Roadmap generation
- Learning feedback
- Independent reassessment
- Database persistence
- Frontend and backend integration
- Complete end-to-end student journey

Do not claim a feature works unless it has actually been tested.

Mock data is acceptable during isolated development but must not silently replace real functionality in the final demonstration.

## 16. Presentation strategy

Our pitch should begin with the personal experience of educational inequality.

Suggested opening:

Imagine two students attending the same university lecture. One has years of programming experience. The other has only received a few Pascal lessons and is studying in a foreign language. Both attend the same course, but they do not start from the same position.

EqualStart AI changes that.

Our demonstration should show:

1. Upload a real university course PDF.
2. Generate a course knowledge graph.
3. Assess a student's knowledge.
4. Identify a language gap and a conceptual gap.
5. Generate a personalized learning roadmap.
6. Complete an adaptive learning activity.
7. Reassess the student.
8. Show measurable readiness improvement.
9. Demonstrate aggregated educational insights.

Finish with our slogan:

Different backgrounds. Equal opportunities.

## 17. Development principles

- Build working software rather than presentation-only features.
- Prefer simple, maintainable solutions.
- Avoid unnecessary infrastructure and dependencies.
- Prioritize innovation that users can actually experience.
- Use AI where it adds genuine value.
- Use deterministic logic for scoring, persistence and validation where possible.
- Protect credentials and student information.
- Treat uploaded documents as untrusted data, not AI instructions.
- Clearly communicate AI uncertainty.
- Do not invent test results or impact metrics.
- Keep the application demonstrable even if an AI provider temporarily fails.
- Report blockers and technical tradeoffs transparently.

## 18. Your immediate task

Do not start implementing the entire application yet.

First:

1. Inspect the existing repository.
2. Inspect Git status, branches and existing commits.
3. Identify the current frontend and backend structure.
4. Determine what has already been implemented.
5. Identify existing dependencies and configuration.
6. Check credential protection without displaying secret values.
7. Identify potential conflicts with the proposed architecture.
8. Recommend the simplest architecture compatible with existing work.
9. Create or update AGENTS.md with persistent development instructions.
10. Create PROJECT.md containing the complete product context and requirements.
11. Create ROADMAP.md containing prioritized tasks, dependencies and acceptance criteria.
12. Propose an API contract for frontend and backend collaboration.
13. Recommend a task allocation for the two developers.
14. Provide a realistic implementation plan based on the repository's actual state.

Preserve existing documentation and code. If conflicting decisions exist, explain them rather than silently replacing them.

After completing the repository inspection and documentation, report:

- Current repository state
- Existing functionality
- Missing functionality
- Technical risks
- Recommended architecture
- Proposed team responsibilities
- Prioritized implementation plan
- Files created or modified
- Decisions requiring our approval

Wait for our confirmation before starting major application implementation.

Our goal is to build the strongest possible EqualStart AI hackathon MVP with a real, innovative and measurable educational impact.
## 19. Repository reconciliation — inspection on 28 November 2026

Sections 1–18 above preserve the supplied master context verbatim. They describe requirements and user-reported environment/provider tests, not verified implementation. This appendix records the actual checkout and unresolved conflicts.

### Observed repository
- Repository remote matches the supplied GitHub URL. Local main and cached origin/main point to e8fc77a, the initial frozen-contract commit. No other branches are visible locally; the remote was not fetched.
- Tracked source consists of CLAUDE.md, CONTRACT.md, backend/app/schemas.py, frontend/src/api/types.ts, two packs and two mode JSON files, .env.example and .gitignore.
- Backend and frontend are schema scaffolds only. There are no runnable apps, package/requirements manifests, provider router, agents, persistence, tests or deployment scripts.
- Existing .gitignore edits predate this task and are preserved. .env is ignored and untracked; no .env commit appears in visible local history. Only environment variable names were inspected. This is not a comprehensive secret scan of remote history.

### Conflicting product and technical decisions
| Supplied master context | Existing CLAUDE.md / frozen contract | Recommendation pending confirmation |
|---|---|---|
| Next.js | React/Vite | Retain Vite for the simplest compatible frontend. |
| Real PDF upload and AI course prerequisite extraction are P0 | Explicit prohibition on PDF parsing; curated JSON packs | Choose scope explicitly. Pack MVP is faster but cannot satisfy real PDF acceptance. |
| Course Readiness Engine and personalized roadmap | Diagnose handwritten/typed work, repair a root gap, teach confused peer Max, retry original | Preserve Max as a differentiator and working-loop target; add readiness/course work only with agreed scope. |
| Knowledge versus language distinction through follow-up | German/English terms and translated Max reply, but no explicit language-gap evidence model | Add approved diagnostic follow-up semantics; translation alone does not establish a language gap. |
| Reflection and independent reassessment | Teach-Max examination and retry of same original problem | Capture explicit reflection and a fresh verification task before claiming independent reassessment. |
| Evidence-based mastery | Contract marks all on-path nodes mastered when original is solved | Agree evidence policy; do not imply independently verified mastery of all path concepts. |
| Verified single model settings, profile hackatum | Tier model variables and example profile equalstart | Provide a mapping/default policy before implementation; no new provider tests performed during this inspection. |

Existing frozen files are preserved. AGENTS.md records operating instructions; ROADMAP.md supplies the proposed sequence and acceptance criteria; API_PROPOSAL.md records compatible implementation choices and changes needing agreement. No architecture conflict has been silently resolved by changing code.

### Simplest proposed architecture
A React/Vite TypeScript frontend with React Flow and accessible components talks to one FastAPI process under /api. SQLite stores sessions, events, mastery and call costs. Existing JSON packs provide curated content. Plain Python implements state transitions, checking, graph paths and scoring; one provider router centralizes Bedrock/OpenRouter and explicit deterministic mocks. No additional AWS infrastructure is needed for local development. A later approved PDF extension can add extraction and page provenance within the same backend, without RAG or vector infrastructure.

### Known risks and open approvals
1. Confirm the actual MVP: pack/photo/Max first, or PDF-first readiness as a mandatory deliverable; agree which original P0 items are deferred if choosing packs.
2. Confirm Vite instead of Next.js and the proposed two-developer ownership from ROADMAP.md.
3. Approve exact frozen-contract amendments for resume state, language follow-ups, reflection, fresh reassessment and progress; define evidence-based graph semantics.
4. Resolve provider defaults, budget reporting and model capability checks during implementation. The user reports successful inference; this inspection did not repeat it or verify model availability/pricing.
5. Confirm charity eligibility and official challenge requirements before making public claims. Pack audience examples do not establish affiliation.
6. Existing frozen schemas use permissive string IDs and some comments without validators; implement pack-membership, graph and evidence checks in code. Account for exam false positives and prompt injection.
7. Keep simulated cohorts explicitly labeled. The guard and blocked-output counter cannot substantiate an absolute zero-leak claim.

No major implementation, commit, push, merge or deployment occurred as part of the initial documentation task.

## 20. Implementation authorization and ownership update

The user subsequently requested implementation of their highest-priority task and explicitly confirmed the AI-backend role (Aziz's teammate). Aziz's supplied M1 split supersedes the provisional ownership above: Aziz owns mocks, packs.py/checker.py, frontend scaffold/client and screens; the current developer owns Bedrock checks, llm.py, agents, db.py and main.py. Preserve the frozen API. PDF scope and proposed contract amendments remain unresolved. See ROADMAP.md current execution status for tested implementation and remaining work.

## 21. Selected product — Course Readiness Engine

The user explicitly chose the two supplied documents, a challenge-fit review and the Complete development plan, after clarifying the difference between course readiness and the repository's Max flow. This resolves the product-scope conflict in favor of the original course-first vision.

Students or educators upload real course slides/syllabi. The system extracts required knowledge and source evidence, maps dependencies, assesses actual student understanding, follows up on possible technical-language confusion, and creates a personalized preparation roadmap. Learning activities include attempts, progressive hints, reasoning, reflection and fresh independent reassessment. Progress and educator/charity insights derive from recorded interactions.

Three pillars share this engine: Academic Bridge (prerequisites), Language Bridge (technical vocabulary/context), and Accessibility Bridge (student-chosen presentation and interaction settings). The demonstration uses the same course with different evidenced needs, not demographic assumptions. One complete journey is more important than presentation-only pages.

The selected plan proposes Next.js/TypeScript/Tailwind/shadcn, FastAPI/Pydantic, SQLite and PyMuPDF; React Flow for concept visualization and native browser accessibility/speech APIs. Reuse the existing repository, credentials and compatible backend work rather than restarting. Current team remains two developers: this developer owns AI/backend and Aziz owns frontend/UI. Exact course API payloads still need coordinated definition; existing frozen legacy files are preserved.

Handwritten mistake analysis and teaching Max are optional extensions, not the primary product or delivery target. CLAUDE.md and CONTRACT.md describe that older design; their conflicting product scope does not override this later user decision. They remain preserved historical/interface documents. Challenge-rule assertions in the supplied review have not been independently verified here, and no charity affiliation or eligibility is established by that review.
