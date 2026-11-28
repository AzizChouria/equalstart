"""
EqualStart API contract — Pydantic models.
FROZEN at Sat 12:30. Any change must be mirrored in frontend/src/api/types.ts
and CONTRACT.md, and both teammates must agree.
"""
from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional, Union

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
AgentRole = Literal["reader", "diagnostician", "max", "examiner", "guard", "brief"]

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
