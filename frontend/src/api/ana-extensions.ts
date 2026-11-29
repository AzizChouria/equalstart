// Moved to types.ts. This re-export keeps the existing imports working.
import type { PdfRef as ServerPdfRef } from "./types";
export type {
  ChipGroup,
  ChipsExtra,
  UploadSlot,
  UploadExtra,
  ShowQuestionPayload,
  DoseExtra,
  MentorQuestionPayload,
  DiagnosticQuestionPayload,
  GraphEvidence,
  GraphGap,
  GraphNodeExtra,
  RichGraph,
  GraphPayload,
  FindingWithTopic,
  TermPair,
  PlanItemExtra,
  RoadmapExtra,
  RichRoadmap,
  BoardSnapshot,
  AnaTurn,
  AnaSessionView,
  AnaNotes,
  OpenReading,
  OpenQuestion,
  ExtraAction,
  MentorAnswerBody,
} from "./types";

/** ana.py also sends `course_id`, the analysed PDF, with each citation (pdf_refs and finding evidence): PageSource needs it to show
 *  the passage on the slide. A proposal for the shared PdfRef in types.ts. */
export interface PdfRef extends ServerPdfRef { course_id?: string }
