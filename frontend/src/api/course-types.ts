// Course-first API. Canonical Python models: backend/app/schemas.py.
// Legacy pack/Max interfaces are unchanged in types.ts.
import type { Term, PackEdge, AnswerFormat, AnswerValue } from "./types";

export interface CourseTerm extends Term {
  fr?: string | null;
}

export interface PageEvidence {
  pdf_page: number;
  source_slide?: number | null;
  excerpt: string;
}
export interface CourseConcept {
  id: string;
  label: CourseTerm;
  description: string;
  role: "taught" | "prerequisite";
  origin: "explicit" | "inferred";
  evidence: PageEvidence[];
}
export interface CourseAnalysis {
  title: string;
  concepts: CourseConcept[];
  edges: PackEdge[];
  terms: CourseTerm[];
}
export interface CourseResponse extends CourseAnalysis {
  course_id: string;
  document_sha256: string;
  page_count: number;
  analyzed_pages?: number[] | null;
  analysis_source: "live" | "mock" | "cached";
  analyzed_at: string;
  session_cost_eur: number;
}
export interface CourseFocus { target: string; prerequisite: string; reason: string; searchTerms?: string[] }
export interface Accessibility { font_scale?: number; high_contrast?: boolean }
export interface CreateStudent {
  course_id: string;
  background?: string;
  programming_languages?: string[];
  spoken_languages?: string[];
  explanation_lang?: string;
  accessibility?: Accessibility;
}
export interface CourseQuestion {
  question_id: string;
  concept_id: string;
  kind: "practical" | "term" | "followup";
  prompt_md: string;
  answer_format: AnswerFormat;
  choices?: string[] | null;
  lang: string;
}
export interface StudentResponse extends CreateStudent {
  student_id: string;
  phase: "diagnostic" | "learning" | "done";
  current_question?: CourseQuestion | null;
  current_module_id?: string | null;
}
export interface NextQuestionResponse { question: CourseQuestion | null }
export interface CourseSubmission {
  submission_id: string;
  question_id: string;
  answer: AnswerValue;
  reasoning?: string | null;
}
export interface ConceptProgress {
  concept_id: string;
  state: "not_assessed" | "demonstrated" | "needs_practice";
}
export interface FindingEvidence { response_id: string; question_id: string; observation: string }
export interface GapFinding {
  concept_id: string;
  gap_type: "concept" | "terminology" | "mixed" | "uncertain";
  evidence: FindingEvidence[];
}
export interface DiagnosticResult {
  response_id: string;
  correct: boolean | null;
  feedback_md: string;
  concept_states: ConceptProgress[];
  finding?: GapFinding | null;
}
export interface Priority { concept_id: string; order: number; why_md: string; builds_on: string[] }
export interface CourseGraph { nodes: ConceptProgress[] }
export interface PrioritiesResponse { graph: CourseGraph; priorities: Priority[] }
export interface CreateModule { submission_id: string; concept_id: string }
export interface ModuleResponse {
  module_id: string;
  student_id: string;
  concept_id: string;
  phase: "practice" | "reflect" | "reassess" | "done";
  explanation_md: string;
  example_md: string;
  challenge: CourseQuestion;
  hints_used?: number;
  reassessment?: CourseQuestion | null;
}
export interface ModuleAttemptResult {
  correct: boolean | null;
  feedback_md: string;
  hint_md?: string | null;
  hints_used: number;
  next: "retry" | "reflect";
}
export interface ReflectionRequest { submission_id: string; text: string }
export interface ReflectionResult { ack_md: string; reassessment: CourseQuestion }
export interface ReassessmentResult { correct: boolean | null; feedback_md: string; concept_state: ConceptProgress }
export interface ProgressRecord {
  response_id: string;
  question_id: string;
  concept_id: string;
  correct: boolean | null;
  recorded_at: string;
}
export interface ProgressResponse {
  initial_evidence: ProgressRecord[];
  initial_findings?: GapFinding[];
  practised: ProgressRecord[];
  reflections: Record<string, string>[];
  reassessment: ProgressRecord[];
  priorities: Priority[];
}

export type MentorQuestionId = "foundation" | "notation" | "terminology" | "transfer" | "practice" | "reassessment";
export type MentorFinding = "concept" | "notation" | "terminology" | "application" | "inconclusive";
export interface MentorAnswerFeedback {
  question_id: MentorQuestionId;
  language: string;
  correct: boolean | null;
  submitted_answer: string | null;
  correct_answer: string;
  explanation: string | null;
}
export interface MentorFeedback {
  answers: MentorAnswerFeedback[];
  course_id: string | null;
  source: PageEvidence | null;
  reflection: string | null;
}
export interface MentorProgress {
  state: ConceptProgress["state"];
  complete: boolean;
  next_action: string;
  source_evidence: PageEvidence | null;
  has_check: boolean;
  can_generate: boolean;
  material_course_id: string | null;
}
export interface MentorRun {
  id: string;
  subject: string;
  source: "reviewed" | "ai";
  prerequisites: { subject: string; reason: string; search_terms?: string[] }[];
  question: { id: MentorQuestionId; prompt: string; choices: string[]; language: string } | null;
  evidence: { question_id: MentorQuestionId; correct: boolean }[];
  review_topic: string | null;
  target_connection: string | null;
  lesson: string | null;
  materials: Record<string, string>;
  assessment_index: number | null;
  assessment_id: string | null;
  assessment_source: "reviewed" | "ai" | null;
  assessment_evidence: PageEvidence | null;
  progress: Record<number, MentorProgress>;
  findings: MentorFinding[];
  syllabus_course_id: string | null;
  syllabus_title: string | null;
  syllabus_evidence: Record<number, PageEvidence>;
}
