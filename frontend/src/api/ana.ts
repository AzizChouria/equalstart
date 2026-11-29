// TEMP: Hamza to move into types.ts
// Ana, the mentor agent: POST /api/chat and GET /api/chat/{session_id}. Mirrors backend/app/ana.py exactly.
import type { CourseQuestion, MentorQuestionId, PageEvidence } from "./course-types";

export type AnaStage =
  | "intake_goal" | "show_prerequisites" | "intake_background" | "request_material" | "check"
  | "language_followup" | "diagnosis" | "prescription" | "first_dose" | "done";

export type AnaEventType = "answer_graded" | "pdf_uploaded" | "chip_selected";

/** AnaEvent (extra fields are rejected by the server). */
export interface AnaEvent {
  type: AnaEventType;
  question_id?: string;      // answer_graded
  course_id?: string;        // pdf_uploaded
  prerequisite_id?: string;  // pdf_uploaded, and chips "confidence" / "skip" ("p0".."p3")
  chip?: string;             // chip_selected: the chip id
  value?: string;            // chip_selected: the chip value
}

/** POST /api/chat. `message` and `event` are mutually exclusive. A UUID `submission_id` is required on every POST. */
export type AnaRequest =
  | { submission_id: string; session_id?: string; message: string; event?: never }
  | { submission_id: string; session_id?: string; event: AnaEvent; message?: never }
  | { submission_id: string; session_id?: string; message?: never; event?: never };  // opens a session

export interface AnaMessage { role: "ana" | "user"; text_md: string }

export type UiActionType =
  | "show_prerequisites" | "request_upload" | "show_question" | "update_graph" | "show_finding"
  | "show_prescription" | "start_module" | "show_chips";

export interface Prerequisite { id: string; subject: string; reason: string }
export interface ShowPrerequisites { goal: string; prerequisites: Prerequisite[] }
export interface RequestUpload { prerequisite_id: string; prerequisite: string; reason: string; optional: boolean }

/** A mentor check question (graded by code on POST /api/mentor/{id}/answer). */
export interface MentorCheckQuestion { id: MentorQuestionId; prompt: string; choices: string[]; language: string }
export interface MentorQuestionPayload {
  source: "mentor";
  question: MentorCheckQuestion;
  answer: { method: "POST"; path: string; assessment_source: "reviewed" | "ai"; assessment_id: string | null; choice_null_means: string };
}
/** A course-first diagnostic follow-up (POST /api/students/{sid}/diagnostic/answer). */
export interface DiagnosticQuestionPayload {
  source: "diagnostic";
  question: CourseQuestion;
  answer: { method: "POST"; path: string };
}
export type ShowQuestion = MentorQuestionPayload | DiagnosticQuestionPayload;

export type GraphState = "not_assessed" | "demonstrated" | "needs_practice";
export interface GraphNode { id: string; label: string; state: GraphState; confidence: number | null }
export interface UpdateGraph { graph: { nodes: GraphNode[]; target: string | null } }

export type AnaGap = "terminology" | "concept" | "mixed" | "uncertain";
export interface FindingEvidence {
  observation: string;
  question_id?: MentorQuestionId;
  correct?: boolean;
  response_id?: string;
  pdf_page?: number;
  source_slide?: number | null;
  excerpt?: string;
}
export interface AnaFinding {
  gap_type: AnaGap;
  label: string;
  source?: "mentor";
  /** ["notation"] when the terminology gap is really about notation. */
  detail?: string[] | null;
  concept_id?: string;
  evidence: FindingEvidence[];
  page_evidence?: PageEvidence | null;
}
export interface ShowFinding { finding: AnaFinding }

export interface RoadmapItem { order: number; concept_id: string; label: string; why_md: string; builds_on: string[] }
export interface Roadmap { goal: string | null; items: RoadmapItem[] }
export interface ShowPrescription { roadmap: Roadmap }

export interface StartModule { module_id: string; concept: string }

export interface Chip { chip: string; value: string; label: string; prerequisite_id?: string }
export interface ShowChips { chips: Chip[] }

export type UiAction =
  | { type: "show_prerequisites"; payload: ShowPrerequisites }
  | { type: "request_upload"; payload: RequestUpload }
  | { type: "show_question"; payload: ShowQuestion }
  | { type: "update_graph"; payload: UpdateGraph }
  | { type: "show_finding"; payload: ShowFinding }
  | { type: "show_prescription"; payload: ShowPrescription }
  | { type: "start_module"; payload: StartModule }
  | { type: "show_chips"; payload: ShowChips };

export interface AnaResponse {
  session_id: string;
  stage: AnaStage;
  messages: AnaMessage[];
  ui_actions: UiAction[];
}

/** GET /api/chat/{session_id}: the same shape, with the whole stored history in `messages`. */
export type AnaSessionView = AnaResponse;

/** Body for POST {answer.path} of a mentor question. The mentor endpoint rejects unknown fields, so no submission_id here. */
export interface MentorAnswerBody {
  question_id: MentorQuestionId;
  choice: number | null;            // null = "I don't know yet"
  assessment_source: "reviewed" | "ai";
  assessment_id: string | null;
}
