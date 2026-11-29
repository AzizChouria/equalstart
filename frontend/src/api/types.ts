// EqualStart API contract — TypeScript mirror of backend/app/schemas.py
// FROZEN at Sat 12:30. Change only together with schemas.py + CONTRACT.md.
// Course-first additions approved by the user on 28 November 2026.
export type * from "./course-types";
import type { ConceptProgress, CourseQuestion, GapFinding, MentorRun, Priority } from "./course-types";

export type Mode = "tum" | "charity";
export type Entry = "upload" | "readiness";

export type Phase =
  | "readiness"
  | "upload"
  | "confirm"
  | "challenge"
  | "teach_max"
  | "retry_original"
  | "done"
  | "escalated";

export type NodeState = "unknown" | "on_path" | "root_gap" | "shaky" | "mastered";

export type AnswerFormat = "number" | "fraction" | "set" | "vector" | "matrix" | "poly" | "choice";
export type Scalar = string | number;
export type AnswerValue = Scalar | Scalar[] | Scalar[][];

export type MaxMood = "confused" | "wavering" | "convinced";
export type AgentRole = "reader" | "diagnostician" | "max" | "examiner" | "guard" | "brief" | "course_analyzer"
  | "readiness_mentor" | "ana_chat" | "quiz_solver" | "prescription" | "diagnosis_summary";

// ---- Pack (public, answers stripped) ----
export interface Term { de: string; en: string }
export interface PublicNode { id: string; label: Term; terms: Term[] }
export interface PackEdge { source: string; target: string }
export interface PublicPack {
  id: string;
  title: Term;
  target_node: string;
  nodes: PublicNode[];
  edges: PackEdge[];
}

// ---- Shared ----
export interface GraphNodeState { id: string; state: NodeState }
export interface GraphState { nodes: GraphNodeState[]; backtrack_path: string[] }

export interface Challenge {
  challenge_id: string;
  node_id: string;
  prompt_md: string;
  answer_format: AnswerFormat;
  choices?: string[] | null;
  hint_md?: string | null;
}

export interface SessionMeta {
  session_id: string;
  phase: Phase;
  graph: GraphState;
  session_cost_eur: number;
  leaks_blocked: number;
}

// ---- Sessions ----
export interface CreateSessionRequest {
  mode: Mode;
  entry?: Entry;
  learner_lang?: string;
  problem_id?: string | null;
}

export interface SessionResponse extends SessionMeta {
  mode: Mode;
  pack_id: string;
  learner_lang: string;
  original_problem: Challenge;
  first_readiness_item?: Challenge | null;
}

// ---- Diagnosis ----
export interface TranscribedStep { index: number; content: string }
export interface DiagnosisCandidate { root_node_id: string; misconception_id: string; confidence: number }
export interface Diagnosis {
  root_node_id: string;
  misconception_id: string;
  misconception_text: string;
  evidence_step_index?: number | null;
  evidence_quote?: string | null;
  confidence: number;
  explanation_md: string;
  alternatives: DiagnosisCandidate[];
}

export interface AttemptResponse extends SessionMeta {
  steps: TranscribedStep[];
  diagnosis: Diagnosis;
}

export interface ReadinessAnswerRequest { challenge_id: string; answer: AnswerValue }
export interface ReadinessAnswerResponse extends SessionMeta {
  correct: boolean;
  next_item?: Challenge | null;
  diagnosis?: Diagnosis | null;
}

export interface ConfirmRequest { agrees: boolean; note?: string | null }
export interface ConfirmResponse extends SessionMeta {
  diagnosis: Diagnosis;
  challenge?: Challenge | null;
}

// ---- Micro-challenges ----
export interface ChallengeAnswerRequest { challenge_id: string; answer: AnswerValue }
export interface ChallengeAnswerResponse extends SessionMeta {
  correct: boolean;
  feedback_md: string;
  next_challenge?: Challenge | null;
}

// ---- Max ----
export interface MaxMessageRequest { message: string }
export interface MaxMessageResponse extends SessionMeta {
  reply: string;
  reply_native?: string | null;
  mood: MaxMood;
  turn: number;
  terms_highlighted: Term[];
}
export interface MaxOpeningResponse extends SessionMeta {
  reply: string;
  reply_native?: string | null;
  mood: MaxMood;
  turn: number;
}

// ---- Examiner ----
export interface ExamScores { correctness: number; clarity: number; terminology: number }
export interface ExamResponse extends SessionMeta {
  fixed: boolean;
  scores: ExamScores;
  evidence_quotes: string[];
  terms_used_correctly: Term[];
  verdict_md: string;
  attempt: number;
}

// ---- Original problem + proof ----
export interface OriginalAnswerRequest { answer: AnswerValue }
export interface ProofOfUnderstanding {
  session_id: string;
  pack_id: string;
  root_node_id: string;
  misconception_text: string;
  evidence_quotes: string[];
  scores: ExamScores;
  original_solved: boolean;
  issued_at: string; // ISO datetime
}
export interface OriginalAnswerResponse extends SessionMeta {
  correct: boolean;
  feedback_md: string;
  proof?: ProofOfUnderstanding | null;
}

// ---- Org views + cost ----
export interface GapCount { node_id: string; label: Term; count: number; share: number }
export interface EscalationBrief {
  session_id: string;
  created_at: string;
  root_node_id: string;
  learner_lang: string;
  bullets: string[];
}
export interface InsightsResponse {
  mode: Mode;
  sessions: number;
  simulated: boolean;
  gap_counts: GapCount[];
  escalations: EscalationBrief[];
}

export interface RoleCost {
  role: AgentRole;
  calls: number;
  input_tokens: number;
  output_tokens: number;
  eur: number;
}
export interface CostResponse {
  session_id?: string | null;
  session_eur: number;
  total_eur: number;
  by_role: RoleCost[];
}

// ---- Static endpoints (added Sat; new types only) ----
export type LlmProvider = "bedrock" | "openrouter" | "mock";
export interface HealthResponse { ok: boolean; llm_provider: LlmProvider }  // GET /api/health
export interface Branding { primary: string; logo_text: string }
export interface ModeInfo { mode: Mode; pack_id: string; title: Term; branding: Branding }  // GET /api/modes -> ModeInfo[]

export interface ErrorResponse { error: string; message: string }

// Ana chat API implemented by the orchestrator.
export interface AnaChip { chip: string; value: string; label: string; prerequisite_id?: string }
export type AnaEvent =
  | { type: "answer_graded"; question_id: string }
  | { type: "pdf_uploaded"; course_id: string; prerequisite_id: string }
  | ({ type: "chip_selected" } & Pick<AnaChip, "chip" | "value" | "prerequisite_id">);

export type AnaRequest = { submission_id: string; session_id?: string | null } & (
  | { message?: string | null; event?: null }
  | { event: AnaEvent; message?: null }
);

export interface Roadmap { goal: string; items: (Priority & { label: string })[] }

export type AnaFinding = (GapFinding & { label: string; source?: never; detail?: never }) | {
  source: "mentor";
  gap_type: Exclude<GapFinding["gap_type"], "uncertain">;
  label: string;
  evidence: { question_id: string; correct: boolean; observation: string }[];
  detail: ("notation" | "terminology" | "concept" | "application")[];
};

type AnaQuestionAction = {
  source: "mentor";
  question: NonNullable<MentorRun["question"]>;
  answer: { method: "POST"; path: string; assessment_source: NonNullable<MentorRun["assessment_source"]>;
    assessment_id: string; choice_null_means: string };
} | {
  source: "diagnostic";
  question: CourseQuestion;
  answer: { method: "POST"; path: string };
};

export type AnaAction =
  | { type: "show_prerequisites"; payload: { goal: string; prerequisites: { id: string; subject: string; reason: string }[] } }
  | { type: "request_upload"; payload: { prerequisite_id: string; prerequisite: string; reason: string; optional: boolean } }
  | { type: "show_question"; payload: AnaQuestionAction }
  | { type: "update_graph"; payload: { graph: { target: string; nodes: {
    id: string; state: ConceptProgress["state"]; label: string; confidence: number | null;
  }[] } } }
  | { type: "show_finding"; payload: { finding: AnaFinding } }
  | { type: "show_prescription"; payload: { roadmap: Roadmap } }
  | { type: "start_module"; payload: { module_id: string; concept: string } }
  | { type: "show_chips"; payload: { chips: AnaChip[] } };

export interface AnaResponse {
  session_id: string;
  stage: "intake_goal" | "show_prerequisites" | "intake_background" | "request_material" | "check"
    | "language_followup" | "diagnosis" | "prescription" | "first_dose" | "done";
  messages: { role: "ana" | "user"; text_md: string }[];
  ui_actions: AnaAction[];
}
