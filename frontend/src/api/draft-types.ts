// DRAFT — replace with types.ts once Hamza's types are merged.
// Course-first API (base /api, JSON, errors are { error, message }). Do not import legacy ./types here.

export interface Bilingual { de: string; en: string }

export interface Evidence { pdf_page: number; source_slide?: number | null; excerpt: string }
export type ConceptRole = "taught" | "prerequisite";
export type ConceptOrigin = "explicit" | "inferred";
export interface Concept {
  id: string;
  label: Bilingual;
  description: string;
  role: ConceptRole;
  origin: ConceptOrigin;
  evidence: Evidence[]; // inferred concepts may have []
}
export interface ConceptEdge { source: string; target: string } // source = prerequisite of target
export interface CourseTerm { de: string; en: string; fr?: string | null }

export interface CourseAnalysis {
  course_id: string;
  content_hash: string;
  title: string;
  source: "live" | "cached";
  analyzed_at: string; // ISO datetime
  concepts: Concept[];
  edges: ConceptEdge[];
  terms: CourseTerm[];
}

// ---- Students ----
export interface Accessibility { font_scale: number; high_contrast: boolean }
export interface CreateStudentRequest {
  course_id: string;
  background: string;
  programming_languages: string[];
  spoken_languages: string[];
  explanation_lang: string;
  accessibility: Accessibility;
}
export interface CreateStudentResponse { student_id: string }

export type StudentPhase = "diagnostic" | "priorities" | "learn" | "progress";
export interface StudentResponse extends Omit<CreateStudentRequest, "course_id"> {
  student_id: string;
  course_id: string;
  phase: StudentPhase;
  current_question_id?: string | null;
  current_module_id?: string | null;
}

// ---- Questions / diagnostic ----
export type QuestionKind = "practical" | "term" | "followup";
export type AnswerFormat = "number" | "text" | "choice";
export interface Question { // never contains answers or rubrics
  question_id: string;
  concept_id: string;
  kind: QuestionKind;
  lang: string;
  prompt_md: string;
  answer_format: AnswerFormat;
  choices?: string[] | null;
}
export type ConceptStateName = "not_assessed" | "demonstrated" | "needs_practice";
export interface ConceptState { concept_id: string; state: ConceptStateName }
export type GapType = "concept" | "terminology" | "mixed" | "uncertain";
export interface Finding {
  concept_id: string;
  gap_type: GapType;
  evidence_response_ids: string[];
  summary_md: string;
}
export interface DiagnosticNextResponse { question: Question | null }
export interface AnswerRequest { submission_id: string; question_id: string; answer: unknown; reasoning?: string | null }
export interface DiagnosticAnswerResponse {
  response_id: string;
  correct: boolean | null; // null = couldn't evaluate (never render as wrong)
  feedback_md: string;
  concept_states: ConceptState[];
  finding?: Finding | null;
}

// ---- Priorities ----
export interface Priority { concept_id: string; order: number; why_md: string; builds_on: string[] }
export interface PrioritiesResponse { concept_states: ConceptState[]; priorities: Priority[] }

// ---- Module ----
export type ModulePhase = "practice" | "reflect" | "reassess" | "completed";
export interface BridgePair { from: string; to: string; note: string }
export interface Bridge { from_lang: string; pairs: BridgePair[] }
export interface Module {
  module_id: string;
  concept_id: string;
  phase: ModulePhase;
  explanation_md: string;
  example_md: string;
  bridge?: Bridge | null;
  current_question: Question;
  hints_used: number;
}
export interface CreateModuleRequest { concept_id: string }
export interface ModuleAttemptResponse {
  attempt_id: string;
  correct: boolean | null;
  feedback_md: string;
  hint_md?: string | null;
  hints_used: number;
  next: "retry" | "reflect";
}
export interface ReflectionRequest { submission_id: string; text: string }
export interface ReflectionResponse { ack_md: string; reassessment: Question }
export interface ReassessRequest { submission_id: string; question_id: string; answer: unknown }
export interface ReassessResponse { correct: boolean | null; feedback_md: string; concept_state: ConceptState }

// ---- Progress ----
export interface DiagnosticRecord {
  response_id: string; question_id: string; concept_id: string; kind: QuestionKind;
  lang: string; correct: boolean | null; answered_at: string;
}
export interface ModuleAttemptRecord { attempt_id: string; question_id: string; correct: boolean | null; hints_used: number; at: string }
export interface ModuleRecord {
  module_id: string;
  concept_id: string;
  status: "in_progress" | "reflected" | "completed";
  attempts: ModuleAttemptRecord[];
  reflection?: { text: string; at: string } | null;
  reassessment?: { question_id: string; correct: boolean | null; at: string } | null;
}
export interface Progress {
  student_id: string;
  course_id: string;
  concept_states: ConceptState[];
  diagnostic: DiagnosticRecord[];
  findings: Finding[];
  modules: ModuleRecord[];
  priorities: Priority[];
}

// ---- Errors ----
export type ApiErrorCode =
  | "bad_request" | "not_found" | "invalid_phase" | "submission_conflict" | "pdf_too_large"
  | "pdf_no_text" | "pdf_encrypted" | "analysis_invalid" | "provider_error" | "provider_timeout";
export interface ApiErrorBody {
  error: ApiErrorCode | string;
  message: string;
  /** Upload errors may say a previous analysis of this document exists. */
  cached_available?: boolean;
  /** ASSUMPTION (confirm with Hamza): course_id of the cached analysis, so GET /courses/{id} can load it. */
  course_id?: string;
}
