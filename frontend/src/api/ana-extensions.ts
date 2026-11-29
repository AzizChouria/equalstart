// Fields backend/app/ana.py sends beyond Hamza's Ana types in types.ts. A proposal for Hamza to fold into types.ts.
import type { AnaAction, AnaFinding, AnaResponse, Roadmap } from "./types";

/** show_chips can also carry one card of rows (e.g. one 1–5 rating per prerequisite) and a single submit chip. */
export interface ChipGroup { id: string; label: string; selected: number | null; options: { value: string; label: string }[] }
export interface ChipsExtra { groups?: ChipGroup[]; submit?: { chip: string; label: string } }

/** request_upload is one card: `slots` lists every prerequisite that can still get an optional PDF. */
export interface UploadSlot { prerequisite_id: string; prerequisite: string; reason: string }
export interface UploadExtra { slots?: UploadSlot[] }

export type ShowQuestionPayload = Extract<AnaAction, { type: "show_question" }>["payload"];
export type MentorQuestionPayload = Extract<ShowQuestionPayload, { source: "mentor" }>;
export type DiagnosticQuestionPayload = Extract<ShowQuestionPayload, { source: "diagnostic" }>;
export type GraphPayload = Extract<AnaAction, { type: "update_graph" }>["payload"]["graph"];

/** The mentor finding also carries `topic` (the skill the questions sampled); its `label` is the prerequisite checked. */
export type FindingWithTopic = AnaFinding & { topic?: string };

/**
 * The plan (show_prescription) from the large tier carries more than Hamza's Roadmap: per item what to do first, how Ana
 * verifies it and a short German ↔ explanation-language term bridge, and which producer wrote the plan.
 */
export interface TermPair { de: string; explanation: string }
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
}
export type AnaSessionView = AnaResponse & { board: BoardSnapshot };

/** Body for POST {answer.path} of a mentor question (the endpoint rejects unknown fields, so no submission_id). */
export interface MentorAnswerBody {
  question_id: string;
  choice: number | null;  // null = "I don't know yet"
  assessment_source: "reviewed" | "ai";
  assessment_id: string;
}
