// The differential diagnosis in Ana's notes (backend/app/differential.py). Code decides every status, from graded answers.
import type { AnaNotes } from "./ana-extensions";
import type { PageEvidence } from "./course-types";

export type HypothesisId = "concept" | "notation" | "terminology" | "application" | "insufficient";
export type HypothesisStatus = "open" | "likely" | "ruled_out";
export type Stage = "foundation" | "notation" | "terminology" | "transfer";

export interface HypothesisRow {
  id: HypothesisId;
  status: HypothesisStatus | null;  // null until every check is over: a status would say whether an answer was right
  supports: Stage[];    // the answers a "likely" rests on
  against: Stage[];     // the answers a "ruled out" rests on
  text: string | null;  // one sentence about the status, in the explanation language
}

export interface DifferentialAnswer {
  language: string;
  result: "right" | "not right";
  student_answer: string;
}

export interface Contrast {
  hypothesis: HypothesisId;
  right: Stage;
  wrong: Stage;
  term: string | null;
  conclusion: string;
  /** Only when a saved excerpt of the student's PDF really contains the term. */
  page: { course_id: string; title: string; evidence: PageEvidence } | null;
}

export interface Differential {
  prerequisite_id: string;
  subject: string;
  language: string;
  bridge: boolean;
  finished: boolean;
  testing: HypothesisId | null;  // what Ana's next question tests; only during a check
  hypotheses: HypothesisRow[];
  answers: Partial<Record<Stage, DifferentialAnswer>>;
  contrast: Contrast | null;  // only sent once every check is over
}

/** `update_notes` and the board snapshot carry it inside the notes. Conversations saved earlier do not have it. */
export type NotesWithDifferential = (AnaNotes & { differential?: Differential[] }) | null;
