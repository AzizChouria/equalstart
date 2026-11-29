"""
EqualStart API contract — Pydantic models.
FROZEN at Sat 12:30. Any change must be mirrored in frontend/src/api/types.ts
and CONTRACT.md, and both teammates must agree.
"""
from __future__ import annotations

from datetime import datetime
from secrets import randbelow
from typing import Annotated, Literal, Optional, Union

from pydantic import BaseModel, Field

# ---------------------------------------------------------------------------
# Enums
# ---------------------------------------------------------------------------
Mode = Literal["tum", "charity"]
Entry = Literal["upload", "readiness"]

Phase = Literal[
    "readiness",       # quick top-down readiness check (entry = readiness)
    "upload",          # waiting for photo / typed attempt (entry = upload)
    "confirm",         # diagnosis shown, student confirms "is this your confusion?"
    "challenge",       # micro-challenges on the root-gap node
    "teach_max",       # student explains to Max (confused peer)
    "retry_original",  # Max convinced -> student re-solves the original problem
    "done",            # solved, Proof of Understanding issued
    "escalated",       # 2 failed Max rounds -> brief sent to human tutor
]

NodeState = Literal[
    "unknown",   # gray
    "on_path",   # amber outline: on the backtrack path
    "root_gap",  # red: diagnosed root cause
    "shaky",     # amber fill: partially repaired
    "mastered",  # green
]

AnswerFormat = Literal["number", "fraction", "set", "vector", "matrix", "poly", "choice"]
Scalar = Union[str, float, int]
AnswerValue = Union[Scalar, list[Scalar], list[list[Scalar]]]

MaxMood = Literal["confused", "wavering", "convinced"]
AgentRole = Literal[
    "reader", "diagnostician", "max", "examiner", "guard", "brief", "course_analyzer",
    "readiness_mentor", "ana_chat", "quiz_solver", "prescription", "diagnosis_summary",
]

# ---------------------------------------------------------------------------
# Content pack (static, loaded from packs/*.json)
# ---------------------------------------------------------------------------
class Term(BaseModel):
    de: str
    en: str


class Misconception(BaseModel):
    id: str
    text: str                 # student-facing description, no solution inside
    signature: str            # what it looks like in written work (for the Diagnostician)


class PackChallenge(BaseModel):
    id: str
    prompt_md: str            # Markdown + KaTeX ($...$)
    answer_format: AnswerFormat
    answer: AnswerValue       # NEVER sent to the frontend
    tolerance: float = 1e-6
    choices: Optional[list[str]] = None
    hint_md: Optional[str] = None


class PackNode(BaseModel):
    id: str
    label: Term
    terms: list[Term] = Field(default_factory=list)   # technical-language bridge
    misconceptions: list[Misconception]
    challenges: list[PackChallenge]


class PackEdge(BaseModel):
    source: str               # prerequisite
    target: str               # concept that depends on it


class DemoAttempt(BaseModel):
    id: str
    problem_id: str
    steps: list[str]          # typed version of the handwritten sheet
    expected_root_node: str
    expected_misconception: str


class OriginalProblem(BaseModel):
    id: str
    prompt_md: str
    answer_format: AnswerFormat
    answer: AnswerValue
    target_node: str


class Pack(BaseModel):
    id: str
    title: Term
    audience: str
    target_node: str
    nodes: list[PackNode]
    edges: list[PackEdge]
    original_problems: list[OriginalProblem]
    demo_attempts: list[DemoAttempt] = Field(default_factory=list)


# Public view of a pack (answers stripped) -> GET /api/packs/{id}
class PublicNode(BaseModel):
    id: str
    label: Term
    terms: list[Term]


class PublicPack(BaseModel):
    id: str
    title: Term
    target_node: str
    nodes: list[PublicNode]
    edges: list[PackEdge]


# ---------------------------------------------------------------------------
# Shared response parts
# ---------------------------------------------------------------------------
class GraphNodeState(BaseModel):
    id: str
    state: NodeState


class GraphState(BaseModel):
    nodes: list[GraphNodeState]
    backtrack_path: list[str] = Field(default_factory=list)  # target -> ... -> root gap (animation order)


class Challenge(BaseModel):
    challenge_id: str
    node_id: str
    prompt_md: str
    answer_format: AnswerFormat
    choices: Optional[list[str]] = None
    hint_md: Optional[str] = None


class SessionMeta(BaseModel):
    """Included in EVERY session-scoped response."""
    session_id: str
    phase: Phase
    graph: GraphState
    session_cost_eur: float
    leaks_blocked: int        # guard counter -> UI shows "answers given away: 0"


# ---------------------------------------------------------------------------
# Sessions
# ---------------------------------------------------------------------------
class CreateSessionRequest(BaseModel):
    mode: Mode
    entry: Entry = "upload"
    learner_lang: str = "en"  # ISO code, e.g. "ar", "uk", "tr"; used by Max + feedback
    problem_id: Optional[str] = None  # default: first original problem of the pack


class SessionResponse(SessionMeta):
    mode: Mode
    pack_id: str
    learner_lang: str
    original_problem: Challenge          # the problem the student failed / will solve
    first_readiness_item: Optional[Challenge] = None  # only when entry == "readiness"


# --- Diagnosis --------------------------------------------------------------
class TranscribedStep(BaseModel):
    index: int
    content: str              # LaTeX-ish plain text of one line of work


class DiagnosisCandidate(BaseModel):
    root_node_id: str
    misconception_id: str
    confidence: float = Field(ge=0, le=1)


class Diagnosis(BaseModel):
    root_node_id: str                 # MUST be a node id of the pack
    misconception_id: str             # MUST belong to root_node_id
    misconception_text: str
    evidence_step_index: Optional[int] = None
    evidence_quote: Optional[str] = None
    confidence: float = Field(ge=0, le=1)
    explanation_md: str               # what went wrong, WITHOUT the final answer
    alternatives: list[DiagnosisCandidate] = Field(default_factory=list)


class AttemptResponse(SessionMeta):   # POST /attempt (multipart: image OR text)
    steps: list[TranscribedStep]
    diagnosis: Diagnosis


class ReadinessAnswerRequest(BaseModel):
    challenge_id: str
    answer: AnswerValue


class ReadinessAnswerResponse(SessionMeta):
    correct: bool
    next_item: Optional[Challenge] = None     # null -> check finished
    diagnosis: Optional[Diagnosis] = None     # set when finished and a gap was found


class ConfirmRequest(BaseModel):
    agrees: bool
    note: Optional[str] = None


class ConfirmResponse(SessionMeta):
    diagnosis: Diagnosis                      # promoted alternative if agrees == false
    challenge: Optional[Challenge] = None     # set when phase == "challenge"


# --- Micro-challenges -------------------------------------------------------
class ChallengeAnswerRequest(BaseModel):
    challenge_id: str
    answer: AnswerValue


class ChallengeAnswerResponse(SessionMeta):
    correct: bool
    feedback_md: str
    next_challenge: Optional[Challenge] = None   # null + phase == "teach_max" -> go to Max


# --- Max (confused peer) ----------------------------------------------------
class MaxMessageRequest(BaseModel):
    message: str


class MaxMessageResponse(SessionMeta):
    reply: str
    reply_native: Optional[str] = None   # same reply in learner_lang (toggle in UI)
    mood: MaxMood
    turn: int
    terms_highlighted: list[Term] = Field(default_factory=list)


class MaxOpeningResponse(SessionMeta):   # GET /max/opening
    reply: str
    reply_native: Optional[str] = None
    mood: MaxMood = "confused"
    turn: int = 0


# --- Examiner ---------------------------------------------------------------
class ExamScores(BaseModel):
    correctness: int = Field(ge=0, le=3)
    clarity: int = Field(ge=0, le=3)
    terminology: int = Field(ge=0, le=3)    # used the course's technical terms correctly


class ExamResponse(SessionMeta):
    fixed: bool                             # was Max's misconception actually repaired?
    scores: ExamScores
    evidence_quotes: list[str]              # the student's own sentences
    terms_used_correctly: list[Term]
    verdict_md: str
    attempt: int                            # 1 or 2; after 2 failed -> phase "escalated"


# --- Original problem + proof -----------------------------------------------
class OriginalAnswerRequest(BaseModel):
    answer: AnswerValue


class ProofOfUnderstanding(BaseModel):
    session_id: str
    pack_id: str
    root_node_id: str
    misconception_text: str
    evidence_quotes: list[str]
    scores: ExamScores
    original_solved: bool
    issued_at: datetime


class OriginalAnswerResponse(SessionMeta):
    correct: bool
    feedback_md: str
    proof: Optional[ProofOfUnderstanding] = None


# ---------------------------------------------------------------------------
# Org views + cost
# ---------------------------------------------------------------------------
class GapCount(BaseModel):
    node_id: str
    label: Term
    count: int
    share: float


class EscalationBrief(BaseModel):
    session_id: str
    created_at: datetime
    root_node_id: str
    learner_lang: str
    bullets: list[str]          # exactly 3 lines for the volunteer/lecturer


class InsightsResponse(BaseModel):
    mode: Mode
    sessions: int
    simulated: bool             # true when seeded demo data is included -> UI shows a label
    gap_counts: list[GapCount]
    escalations: list[EscalationBrief]


class RoleCost(BaseModel):
    role: AgentRole
    calls: int
    input_tokens: int
    output_tokens: int
    eur: float


class CostResponse(BaseModel):
    session_id: Optional[str] = None
    session_eur: float
    total_eur: float
    by_role: list[RoleCost]


# ---------------------------------------------------------------------------
# Static endpoints (added Sat; new types only, no existing shape changed)
# ---------------------------------------------------------------------------
LlmProvider = Literal["bedrock", "openrouter", "mock"]


class HealthResponse(BaseModel):    # GET /api/health
    ok: bool
    llm_provider: LlmProvider


class Branding(BaseModel):
    primary: str                # hex colour, e.g. "#3070B3"
    logo_text: str


class ModeInfo(BaseModel):          # GET /api/modes -> list[ModeInfo]
    mode: Mode
    pack_id: str
    title: Term
    branding: Branding


class ErrorResponse(BaseModel):
    error: str                  # machine code, e.g. "invalid_phase", "llm_unavailable"
    message: str

# Course-first API additions (approved 28 November 2026). Legacy types above are unchanged.
"""Course-first API, kept separate from the frozen legacy pack/Max contract."""
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator




class CourseModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class MentorGoal(CourseModel):
    subject: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
    syllabus_course_id: str | None = Field(default=None, min_length=1, max_length=80)
    background: Literal["fr_pascal"] | None = None


MentorSearchTerm = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=64)]


class MentorPrerequisite(CourseModel):
    subject: str = Field(min_length=2, max_length=80)
    reason: str = Field(min_length=10, max_length=260)
    search_terms: list[MentorSearchTerm] = Field(default_factory=list, max_length=8)
    syllabus_concept_id: str | None = Field(default=None, max_length=64)


class MentorPlan(CourseModel):
    prerequisites: list[MentorPrerequisite] = Field(min_length=3, max_length=4)


MentorStage = Literal["foundation", "notation", "terminology", "transfer", "practice", "reassessment"]


class MentorQuestion(CourseModel):
    id: MentorStage
    prompt: str
    choices: list[str]
    language: str


class MentorAnswer(CourseModel):
    question_id: MentorStage
    choice: Annotated[int, Field(strict=True, ge=0, le=2)] | None
    assessment_source: Literal["reviewed", "ai"]
    assessment_id: str | None = None


class MentorEvidence(CourseModel):
    question_id: MentorStage
    correct: bool


class MentorMaterial(CourseModel):
    prerequisite_index: int = Field(strict=True, ge=0, le=3)
    course_id: str = Field(min_length=1, max_length=80)


class MentorCheckRequest(CourseModel):
    prerequisite_index: int = Field(strict=True, ge=0, le=3)


class MentorQuestionDraft(CourseModel):
    prompt: str = Field(min_length=12, max_length=700)
    choices: list[Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=180)]] = Field(min_length=3, max_length=3)
    answer: int = Field(strict=True, ge=0, le=2)


class MentorCheckDraft(CourseModel):
    model_config = ConfigDict(extra="ignore")

    source_concept_id: str
    topic: str = Field(min_length=2, max_length=120)
    target_connection: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
    lesson: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1200)]
    foundation: MentorQuestionDraft
    transfer: MentorQuestionDraft
    practice: MentorQuestionDraft
    reassessment: MentorQuestionDraft

    @model_validator(mode="before")
    @classmethod
    def normalize_questions(cls, value):
        if not isinstance(value, dict):
            return value
        questions = value.get("questions")
        if isinstance(questions, list):
            stages = set(cls.model_fields) - {"source_concept_id", "topic", "target_connection", "lesson"}
            normalized = {key: item for key, item in value.items() if key not in stages and key != "questions"}
            for question in questions:
                if not isinstance(question, dict) or not isinstance(stage := question.get("id"), str):
                    raise ValueError("Give every question a stage id.")
                if stage not in stages or stage in normalized:
                    raise ValueError("Question stage ids must be known and unique.")
                if "correct_answer" in question:
                    choices = [question.get("distractor_1"), question.get("distractor_2")]
                    answer = randbelow(3)
                    choices.insert(answer, question["correct_answer"])
                else:
                    labeled, label = question.get("choices"), question.get("answer")
                    if not isinstance(labeled, dict) or labeled.keys() != {"A", "B", "C"} or label not in ("A", "B", "C"):
                        raise ValueError("Give a correct answer and two distractors.")
                    choices, answer = [labeled[letter] for letter in "ABC"], "ABC".index(label)
                normalized[stage] = {"prompt": question.get("prompt"), "choices": choices, "answer": answer}
            return normalized
        # Some Bedrock responses put the whole tool payload under the first stage.
        nested = value.get("foundation")
        if isinstance(nested, dict) and {"source_concept_id", "foundation"} <= nested.keys():
            return nested
        return value


class MentorBridgeDraft(MentorCheckDraft):
    notation: MentorQuestionDraft
    terminology: MentorQuestionDraft


class QuizSolution(CourseModel):
    id: MentorStage
    choice: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=180)]
    explanation: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=320)]


class QuizSolutions(CourseModel):
    solutions: list[QuizSolution] = Field(min_length=4, max_length=6)

    @model_validator(mode="before")
    @classmethod
    def from_stage_keys(cls, value):
        if isinstance(value, dict) and "solutions" not in value:
            return {"solutions": [dict(solution, id=stage) if isinstance(solution, dict) else solution
                                  for stage, solution in value.items()]}
        return value


class MentorAnswerFeedback(CourseModel):
    question_id: MentorStage
    language: str
    correct: bool | None
    submitted_answer: str | None
    correct_answer: str
    explanation: str | None = None


class MentorFeedback(CourseModel):
    answers: list[MentorAnswerFeedback]
    course_id: str | None
    source: PageEvidence | None
    reflection: str | None = None


class MentorReflection(CourseModel):
    assessment_id: Annotated[str, StringConstraints(min_length=1, max_length=120)]
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class MentorProgress(CourseModel):
    state: Literal["not_assessed", "demonstrated", "needs_practice"]
    complete: bool
    next_action: str
    source_evidence: PageEvidence | None = None
    has_check: bool = False
    can_generate: bool = True
    material_course_id: str | None = None


class MentorRun(MentorPlan):
    id: str
    subject: str
    source: Literal["reviewed", "ai"]
    question: MentorQuestion | None
    evidence: list[MentorEvidence]
    review_topic: str | None
    target_connection: str | None
    lesson: str | None
    materials: dict[int, str]
    assessment_index: int | None
    assessment_id: str | None
    assessment_source: Literal["reviewed", "ai"] | None
    assessment_evidence: PageEvidence | None
    progress: dict[int, MentorProgress]
    findings: list[Literal["concept", "notation", "terminology", "application", "inconclusive"]]
    syllabus_course_id: str | None = None
    syllabus_title: str | None = None
    syllabus_evidence: dict[int, PageEvidence] = Field(default_factory=dict)


class PageEvidence(CourseModel):
    pdf_page: int = Field(ge=1)
    source_slide: int | None = Field(default=None, ge=1)
    excerpt: str = Field(min_length=1, max_length=1500)


class CourseTerm(Term):
    fr: str | None = Field(default=None, min_length=1)


class CourseConcept(CourseModel):
    id: str = Field(pattern=r"^[a-z][a-z0-9_]{0,63}$")
    label: CourseTerm
    description: str = Field(min_length=1, max_length=2000)
    role: Literal["taught", "prerequisite"]
    origin: Literal["explicit", "inferred"]
    evidence: list[PageEvidence] = Field(max_length=5)


class CourseAnalysis(CourseModel):
    title: str = Field(min_length=1, max_length=250)
    concepts: list[CourseConcept] = Field(min_length=1, max_length=6)
    edges: list[PackEdge] = Field(max_length=20)
    terms: list[CourseTerm] = Field(max_length=20)


class CourseResponse(CourseAnalysis):
    course_id: str
    document_sha256: str
    page_count: int
    analyzed_pages: list[int] | None = None
    analysis_source: Literal["live", "mock", "cached"]
    analyzed_at: str
    session_cost_eur: float


class Accessibility(CourseModel):
    font_scale: float = Field(default=1, ge=1, le=2)
    high_contrast: bool = False


class CreateStudent(CourseModel):
    course_id: str
    background: str = Field(default="", max_length=2000)
    programming_languages: list[str] = Field(default_factory=list, max_length=10)
    spoken_languages: list[str] = Field(default_factory=list, max_length=10)
    explanation_lang: str = Field(default="en", min_length=2, max_length=10)
    accessibility: Accessibility = Field(default_factory=Accessibility)


class CourseQuestion(CourseModel):
    question_id: str
    concept_id: str
    kind: Literal["practical", "term", "followup"]
    prompt_md: str
    answer_format: AnswerFormat
    choices: list[str] | None = None
    lang: str


class StudentResponse(CreateStudent):
    student_id: str
    phase: Literal["diagnostic", "learning", "done"]
    current_question: CourseQuestion | None = None
    current_module_id: str | None = None


class NextQuestionResponse(CourseModel):
    question: CourseQuestion | None


class CourseSubmission(CourseModel):
    submission_id: str = Field(min_length=1, max_length=100)
    question_id: str
    answer: AnswerValue
    reasoning: str | None = Field(default=None, max_length=3000)


class ConceptProgress(CourseModel):
    concept_id: str
    state: Literal["not_assessed", "demonstrated", "needs_practice"]


class FindingEvidence(CourseModel):
    response_id: str
    question_id: str
    observation: str


class GapFinding(CourseModel):
    concept_id: str
    gap_type: Literal["concept", "terminology", "mixed", "uncertain"]
    evidence: list[FindingEvidence]


class DiagnosticResult(CourseModel):
    response_id: str
    correct: bool | None
    feedback_md: str
    concept_states: list[ConceptProgress]
    finding: GapFinding | None = None


class Priority(CourseModel):
    concept_id: str
    order: int = Field(ge=1)
    why_md: str
    builds_on: list[str]


class PrioritiesResponse(CourseModel):
    graph: "CourseGraph"
    priorities: list[Priority]


class CourseGraph(CourseModel):
    nodes: list[ConceptProgress]


class CreateModule(CourseModel):
    submission_id: str = Field(min_length=1, max_length=100)
    concept_id: str


class ModuleResponse(CourseModel):
    module_id: str
    student_id: str
    concept_id: str
    phase: Literal["practice", "reflect", "reassess", "done"]
    explanation_md: str
    example_md: str
    challenge: CourseQuestion
    hints_used: int = 0
    reassessment: CourseQuestion | None = None


class ModuleAttemptResult(CourseModel):
    correct: bool | None
    feedback_md: str
    hint_md: str | None = None
    hints_used: int
    next: Literal["retry", "reflect"]


class ReflectionRequest(CourseModel):
    submission_id: str = Field(min_length=1, max_length=100)
    text: str = Field(min_length=1, max_length=3000)


class ReflectionResult(CourseModel):
    ack_md: str
    reassessment: CourseQuestion


class ReassessmentResult(CourseModel):
    correct: bool | None
    feedback_md: str
    concept_state: ConceptProgress


class ProgressRecord(CourseModel):
    response_id: str
    question_id: str
    concept_id: str
    correct: bool | None
    recorded_at: str


class ProgressResponse(CourseModel):
    initial_evidence: list[ProgressRecord]
    initial_findings: list[GapFinding] = Field(default_factory=list)
    practised: list[ProgressRecord]
    reflections: list[dict[str, str]]
    reassessment: list[ProgressRecord]
    priorities: list[Priority]
