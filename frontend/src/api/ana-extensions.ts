// Fields backend/app/ana.py sends beyond Hamza's Ana types in types.ts. A proposal for Hamza to fold into types.ts.
import type { PageEvidence } from "./course-types";
import type { AnaAction, AnaFinding, AnaResponse, Roadmap } from "./types";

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
/** `course_id` is the analysed PDF: PageSource needs it to show the passage on the slide. */
export interface PdfRef extends PageEvidence { course_id?: string }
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
 * The plan (show_prescription) from the large tier carries more than Hamza's Roadmap: per item what to do first, how Ana
 * verifies it and a short German ↔ explanation-language term bridge, and which producer wrote the plan.
 */
/** Both sides are short terms (at most 3 words); `gloss` is an optional explanation. */
export interface TermPair { de: string; explanation: string; gloss?: string | null }
export interface PlanItemExtra { first_step_md?: string; verify_md?: string; term_bridge?: TermPair[] }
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

export interface OpenQuestion { prerequisite_id: string; subject: string; prompt: string; language: string }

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
