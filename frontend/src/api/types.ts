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
  | ({ type: "chip_selected"; course_id?: string } & Pick<AnaChip, "chip" | "value" | "prerequisite_id">);

export type AnaRequest = { submission_id: string; session_id?: string | null } & (
  | { message?: string | null; event?: null }
  | { event: AnaEvent; message?: null }
  | { studio_run_id: string; event?: null; message?: null }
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

// What ana.py and prescription.py send beyond the base Ana types above (moved from ana-extensions.ts, unchanged).
// The server-side shapes are in backend/app/ana.py, prescription.py and diagnosis.py. See CONTRACT.md.
/** show_chips can also carry one card of rows (e.g. one 1–5 rating per prerequisite) and a single submit chip. */
export interface ChipGroup { id: string; label: string; selected: number | null; options: { value: string; label: string }[] }
export interface ChipsExtra { groups?: ChipGroup[]; submit?: { chip: string; label: string } }

/** request_upload is one card: `slots` lists every prerequisite that can still get an optional PDF. */
export interface UploadSlot { prerequisite_id: string; prerequisite: string; reason: string }
export interface UploadExtra { slots?: UploadSlot[] }

export type ShowQuestionPayload = Extract<AnaAction, { type: "show_question" }>["payload"];
/** The first dose: the mentor's practice question comes with its lesson, the fresh question (reassessment) without it. */
export interface DoseExtra {
  phase?: "practice" | "reassessment";
  lesson?: { topic: string | null; text_md: string | null; term_bridge: TermPair[] };
}
export type MentorQuestionPayload = Extract<ShowQuestionPayload, { source: "mentor" }> & DoseExtra;
export type DiagnosticQuestionPayload = Extract<ShowQuestionPayload, { source: "diagnostic" }>;
type BaseGraph = Extract<AnaAction, { type: "update_graph" }>["payload"]["graph"];

/** What a check showed for one prerequisite, read by the server from the stored run. Present once the prerequisite was checked. */
export interface GraphEvidence {
  question_id: string;
  language: string;
  prompt: string;
  student_answer: string;
  result: "right" | "not right" | "unsure";
}
export interface PdfRef { pdf_page: number; source_slide?: number | null; excerpt?: string }
export type GraphGap = "terminology" | "concept" | "mixed" | "not_sure";
export interface GraphNodeExtra {
  gap: GraphGap | null;
  detail: string[];            // ["notation"] when a terminology gap is really about notation
  answers_right: number;       // counts, not percentages ("3 of 4 answers right")
  answers_total: number;
  evidence: GraphEvidence[];
  pdf_refs: PdfRef[];
  /** What the node was before the first lesson's fresh question was answered right. */
  history: { was: GraphGap | null; detail: string[] } | null;
  rating_differs: boolean;     // confidence >= 4 and a gap, or confidence <= 2 and demonstrated
}
/** update_graph carries per-node detail and what the student brings (languages), for the three-column readiness graph. */
export type RichGraph = Omit<BaseGraph, "nodes"> & {
  nodes: (BaseGraph["nodes"][number] & Partial<GraphNodeExtra>)[];
  bring?: { prior_languages: string[]; spoken_languages: string[] };
};
export type GraphPayload = RichGraph;

/** The mentor finding also carries `topic` (the skill the questions sampled); its `label` is the prerequisite checked. */
export type FindingWithTopic = AnaFinding & { topic?: string };

/**
 * The plan (show_prescription) from the large tier carries more than Roadmap: per item what to do first, how Ana
 * verifies it and a short German ↔ explanation-language term bridge, and which producer wrote the plan.
 */
/** Both sides are short terms (at most 3 words); `gloss` is an optional explanation. */
export interface TermPair { de: string; explanation: string; gloss?: string | null }
export interface PlanItemExtra { first_step_md?: string; verify_md?: string; term_bridge?: TermPair[]; skill_checked?: string }
export interface RoadmapExtra { source?: "large" | "mid" | "default"; source_label?: string }
export type RichRoadmap = Omit<Roadmap, "items"> & RoadmapExtra & { items: (Roadmap["items"][number] & PlanItemExtra)[] };

/** GET /api/chat/{id}: everything the board shows, built by the server from stored state. */
export interface BoardSnapshot {
  goal: string | null;
  prerequisites: { id: string; subject: string; reason: string }[];
  graph: GraphPayload | null;
  finding: FindingWithTopic | null;
  roadmap: RichRoadmap | null;
  module_id: string | null;
  question: ShowQuestionPayload | null;
  /** False while the plan is still being written in the background. */
  plan_ready?: boolean;
  notes?: AnaNotes | null;
  open_readings?: OpenReading[];
}
/** Every turn also carries the explanation language: the interface follows it. */
export type AnaTurn = AnaResponse & { language?: string };
export type AnaSessionView = AnaTurn & { board: BoardSnapshot };

/** Ana's working hypothesis between two check questions. `next` is the question she asks next, null when none is left. */
export interface AnaNotes {
  subject: string;
  hypothesis: string;
  confidence: "low" | "medium" | "high";
  next: string | null;
  why: string | null;
}

/** An AI's reading of the student's own explanation. Never graded: it can support or soften a result, not change it. */
export interface OpenReading {
  prerequisite_id: string;
  subject: string;
  prompt: string;
  answer: string;
  understands_concept: "yes" | "partly" | "no" | "unclear" | null;  // null: saved, but the model was not available
  misconception: string | null;
  quote: string | null;                                             // always the student's own words
  effect: "supports" | "softens" | null;
}

export interface OpenQuestion { prerequisite_id: string; subject: string; prompt: string; language: string; kind?: "study_languages" }

/** Actions beyond AnaAction. The open answer is sent as chip_selected "open_answer" (or "skip_open"). */
export type ExtraAction =
  | { type: "update_notes"; payload: { notes: AnaNotes | null; open_readings: OpenReading[] } }
  | { type: "ask_open_question"; payload: OpenQuestion };

/** Body for POST {answer.path} of a mentor question (the endpoint rejects unknown fields, so no submission_id). */
export interface MentorAnswerBody {
  question_id: string;
  choice: number | null;  // null = "I don't know yet"
  assessment_source: "reviewed" | "ai";
  assessment_id: string;
}
