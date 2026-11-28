// FIXTURE — not real analysis
// Stand-in for the backend's learning module (backend/app/learning.py): explanation, worked example, a practice
// question with three progressive hints, a reflection, a fresh reassessment question and progress. Texts and
// answers are copied from that file; the real backend keeps answers private. State lives in sessionStorage.
import type {
  ConceptProgress, CourseQuestion, CourseSubmission, ModuleAttemptResult, ModuleResponse, ProgressResponse,
  ReassessmentResult, ReflectionRequest, ReflectionResult,
} from "../course-types";
import { FIXTURE_STUDENT_ID, fixtureAssignmentFinding, fixtureEvidence, fixturePriorities } from "./diagnostic";

const KEY = "equalstart.fixture.module.v1";

type Activity = "assignment" | "terminology" | "condition" | "loop";
type Reassess = { prompt: string; expected: number | string; choices?: string[] };
const ACTIVITIES: Record<Activity, { explanation: string; example: string; practice: [string, number]; hints: [string, string, string]; reassess: Reassess }> = {
  assignment: {
    explanation: "Java evaluates the right-hand side first, then stores the result in the variable on the left.",
    example: "With `n = 2`, the statement `n = n + 1;` reads 2, adds 1 and stores 3 back in `n`.",
    practice: ["Start with `x = 4`. Run `x = x + 3;` then `y = x - 2;`. What is `y`?", 5],
    hints: ["Read the right-hand side with the old value before updating the variable.", "Write the variable's value after each line. Read the next line using that new value.", "Keep a separate column for each variable. A line changes only the variable on its left."],
    reassess: { prompt: "Start with `count = 8` and `total = 4`. Run `total = total + count;` then `count = total / 2;`. What is `count`?", expected: 6 },
  },
  terminology: {
    explanation: "German **Zuweisung** and French **affectation** both mean assignment. Pascal uses `:=`; Java uses `=`. Java tests equality with `==`.",
    example: "Pascal's `n := n + 1;` and Java's `n = n + 1;` both increase and store the value of `n`.",
    practice: ["Start with `n = 6`. Read the Java assignment (Zuweisung) `n = n - 2;`. What value is now stored in `n`?", 4],
    hints: ["Recall what Pascal's `:=` does before reading the Java symbol.", "Find the variable on the left. Work out the expression on the right using its previous value.", "Explain the right-hand expression and the store operation as two separate steps."],
    reassess: {
      prompt: "Which line correctly translates the Pascal assignment `total := total + bonus;` to Java and gives the new value when `total = 7` and `bonus = 5`?",
      expected: "C", choices: ["A. `total := total + bonus;` gives 12", "B. `total = total + bonus;` gives 7", "C. `total = total + bonus;` gives 12"],
    },
  },
  condition: {
    explanation: "An if/else evaluates one condition and executes exactly one branch.",
    example: "If `k = -1`, the condition `k > 0` is false, so Java executes the else branch.",
    practice: ["Start with `x = 9`. If `x > 4`, set `y = x - 3`; otherwise set `y = x + 3`. What is `y`?", 6],
    hints: ["Evaluate the comparison first.", "Choose one branch based on that truth value.", "Only compute the expression inside the chosen branch."],
    reassess: { prompt: "Start with `x = 4`. If `x > 4`, set `y = 1`; otherwise set `y = x * 2`. What is `y`?", expected: 8 },
  },
  loop: {
    explanation: "A while loop checks its condition before each iteration, including the first one.",
    example: "With `n = 5`, the loop `while (n > 3) { n = n - 1; }` checks 5, then 4, then 3 and stops.",
    practice: ["Start with `x = 10` and `y = 4`. While `x != y`, replace the larger with the larger minus the smaller. What is `x` at the end?", 2],
    hints: ["Start a table with columns for `x` and `y`.", "At each iteration, change only the larger value, then recheck `x != y`.", "Stop as soon as the two values are equal. Read the last value in the `x` column."],
    reassess: { prompt: "Start with `x = 15` and `y = 6`. While `x != y`, replace the larger with the larger minus the smaller. What is `x` at the end?", expected: 3 },
  },
};

interface Record_ { response_id: string; question_id: string; concept_id: string; correct: boolean | null; recorded_at: string }
interface State {
  id: string; conceptId: string; activity: Activity; phase: ModuleResponse["phase"]; hintsUsed: number;
  requests: Record<string, { action: string; input: unknown; response: unknown }>;
  attempts: Record_[]; reflection: { module_id: string; concept_id: string; text: string; recorded_at: string; ack: string } | null;
  reassessed: Record_[]; reassessedState: ConceptProgress["state"] | null;
}
const load = (): State | null => { try { const r = window.sessionStorage.getItem(KEY); return r ? (JSON.parse(r) as State) : null; } catch { return null; } };
const save = (s: State) => { try { window.sessionStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ } };
const fail = (status: number, code: string, message: string) => Object.assign(new Error(message), { status, code });

const question = (): CourseQuestion => ({
  question_id: "fixture-m-practice", concept_id: "", kind: "practical", prompt_md: "", answer_format: "number", choices: null, lang: "en",
});

const reassessQuestion = (s: State): CourseQuestion => {
  const r = ACTIVITIES[s.activity].reassess;
  return { question_id: "fixture-m-reassess", concept_id: s.conceptId, kind: "practical", prompt_md: r.prompt,
    answer_format: r.choices ? "choice" : "number", choices: r.choices ?? null, lang: "en" };
};

const toModule = (s: State): ModuleResponse => {
  const a = ACTIVITIES[s.activity];
  return {
    module_id: s.id, student_id: FIXTURE_STUDENT_ID, concept_id: s.conceptId, phase: s.phase,
    explanation_md: a.explanation, example_md: a.example,
    challenge: { ...question(), concept_id: s.conceptId, prompt_md: a.practice[0] },
    hints_used: s.hintsUsed, reassessment: s.reflection ? reassessQuestion(s) : null,
  };
};

const rec = (qid: string, concept: string, correct: boolean | null): Record_ => ({
  response_id: `fixture-lr-${Math.random().toString(36).slice(2, 10)}`, question_id: qid, concept_id: concept, correct, recorded_at: new Date().toISOString(),
});

/** concept id → state after a finished reassessment (used by the priorities and progress fixtures). */
export function fixtureReassessedStates(): Record<string, ConceptProgress["state"]> {
  const s = load();
  return s?.reassessedState ? { [s.conceptId]: s.reassessedState } : {};
}

/** The id of the fixture student's module, if one was created (for resume). */
export const fixtureModuleId = (): string | null => load()?.id ?? null;

/** POST /students/{sid}/module. Same rules as the backend: one module per learner, concept must be a priority. */
export function fixtureCreateModule(conceptId: string, submissionId: string): ModuleResponse {
  const existing = load();
  if (existing) {
    if (existing.conceptId === conceptId) return toModule(existing);
    throw fail(409, "invalid_phase", "This student already has a learning module.");
  }
  if (!fixturePriorities().priorities.some((p) => p.concept_id === conceptId)) {
    throw fail(422, "module_unavailable", "Choose an assessed concept listed in your priorities.");
  }
  const activity: Activity | null =
    conceptId === "assignment" ? (fixtureAssignmentFinding()?.gap_type === "terminology" ? "terminology" : "assignment")
    : conceptId === "selection_if_else" ? "condition"
    : conceptId === "iteration_while" ? "loop" : null;
  if (!activity) throw fail(422, "module_unavailable", "Choose an assessed concept listed in your priorities.");
  const s: State = { id: `fixture-m-${submissionId.slice(0, 8)}`, conceptId, activity, phase: "practice", hintsUsed: 0, requests: {}, attempts: [], reflection: null, reassessed: [], reassessedState: null };
  save(s);
  return toModule(s);
}

/** GET /modules/{mid}. */
export function fixtureGetModule(mid: string): ModuleResponse {
  const s = load();
  if (!s || s.id !== mid) throw fail(404, "not_found", "Learning module not found.");
  return toModule(s);
}

/** POST /modules/{mid}/attempt. */
export function fixtureAttempt(mid: string, sub: CourseSubmission): ModuleAttemptResult {
  const s = load();
  if (!s || s.id !== mid) throw fail(404, "not_found", "Learning module not found.");
  const prior = s.requests[sub.submission_id];
  if (prior) {
    if (prior.action !== "attempt" || JSON.stringify(prior.input) !== JSON.stringify(sub)) throw fail(409, "submission_conflict", "This submission ID was used for a different module action.");
    return prior.response as ModuleAttemptResult;
  }
  if (s.phase !== "practice") throw fail(409, "invalid_phase", `This module is in the ${s.phase} phase.`);
  if (sub.question_id !== "fixture-m-practice") throw fail(409, "invalid_question", "This question is not active in this module.");
  const a = ACTIVITIES[s.activity];
  const n = typeof sub.answer === "number" ? sub.answer : typeof sub.answer === "string" && /^[+-]?\d{1,12}$/.test(sub.answer.trim()) ? Number(sub.answer) : NaN;
  const correct = Number.isFinite(n) ? n === a.practice[1] : null;
  let hint: string | null = null;
  let feedback: string;
  if (correct === null) feedback = "Enter the value as a whole number.";
  else if (correct) { feedback = "That trace gives the expected result. Explain the rule you applied before trying a fresh question."; s.phase = "reflect"; }
  else {
    feedback = "That value differs from the expected result. Check how the values change after each step.";
    hint = a.hints[s.hintsUsed];
    s.hintsUsed += 1;
    if (s.hintsUsed === a.hints.length) s.phase = "reflect";
  }
  s.attempts.push(rec(sub.question_id, s.conceptId, correct));
  const result: ModuleAttemptResult = { correct, feedback_md: feedback, hint_md: hint, hints_used: s.hintsUsed, next: s.phase === "reflect" ? "reflect" : "retry" };
  s.requests[sub.submission_id] = { action: "attempt", input: sub, response: result };
  save(s);
  return result;
}

const ACK = "Reflection saved. Apply the same idea to this new question.";

/** POST /modules/{mid}/reflection. A nonempty reflection opens the fresh question; replays return the same one. */
export function fixtureReflection(mid: string, body: ReflectionRequest): ReflectionResult {
  const text = body.text.trim();
  if (!text) throw fail(422, "reflection_required", "Write a short reflection before reassessing.");
  const s = load();
  if (!s || s.id !== mid) throw fail(404, "not_found", "Learning module not found.");
  const prior = s.requests[body.submission_id];
  if (prior) {
    if (prior.action !== "reflection" || JSON.stringify(prior.input) !== JSON.stringify(body)) throw fail(409, "submission_conflict", "This submission ID was used for a different module action.");
    return prior.response as ReflectionResult;
  }
  if (!s.reflection) {
    if (s.phase !== "reflect") throw fail(409, "invalid_phase", `This module is in the ${s.phase} phase.`);
    s.reflection = { module_id: s.id, concept_id: s.conceptId, text, recorded_at: new Date().toISOString(), ack: ACK };
    s.phase = "reassess";
  } else if (text !== s.reflection.text) {
    throw fail(409, "invalid_phase", "The reflection is already saved.");
  }
  const result: ReflectionResult = { ack_md: s.reflection.ack, reassessment: reassessQuestion(s) };
  s.requests[body.submission_id] = { action: "reflection", input: body, response: result };
  save(s);
  return result;
}

/** POST /modules/{mid}/reassess. A gradeable answer finishes the module; an ungradeable one leaves it open. */
export function fixtureReassess(mid: string, sub: CourseSubmission): ReassessmentResult {
  const s = load();
  if (!s || s.id !== mid) throw fail(404, "not_found", "Learning module not found.");
  const prior = s.requests[sub.submission_id];
  if (prior) {
    if (prior.action !== "reassess" || JSON.stringify(prior.input) !== JSON.stringify(sub)) throw fail(409, "submission_conflict", "This submission ID was used for a different module action.");
    return prior.response as ReassessmentResult;
  }
  if (s.phase !== "reassess") throw fail(409, "invalid_phase", `This module is in the ${s.phase} phase.`);
  if (sub.question_id !== "fixture-m-reassess") throw fail(409, "invalid_question", "This question is not active in this module.");
  const r = ACTIVITIES[s.activity].reassess;
  let correct: boolean | null;
  if (r.choices) {
    const a = typeof sub.answer === "string" ? sub.answer.trim().toUpperCase() : "";
    const choice = r.choices.find((c) => a === c[0] || a === c.toUpperCase());
    correct = choice ? choice[0] === r.expected : null;
  } else {
    const n = typeof sub.answer === "number" ? sub.answer : typeof sub.answer === "string" && /^[+-]?\d{1,12}$/.test(sub.answer.trim()) ? Number(sub.answer) : NaN;
    correct = Number.isFinite(n) ? n === r.expected : null;
  }
  const state: ConceptProgress["state"] = correct === true ? "demonstrated" : "needs_practice";
  let feedback: string;
  if (correct === null) feedback = r.choices ? "Choose one of the listed answers." : "Enter a whole number to finish the reassessment.";
  else {
    feedback = correct ? "You applied the concept correctly on a fresh question." : "This fresh question still needs practice. Review your worked example and reflection.";
    s.reassessedState = state;
    s.phase = "done";
  }
  s.reassessed.push(rec(sub.question_id, s.conceptId, correct));
  const result: ReassessmentResult = { correct, feedback_md: feedback, concept_state: { concept_id: s.conceptId, state } };
  s.requests[sub.submission_id] = { action: "reassess", input: sub, response: result };
  save(s);
  return result;
}

/** GET /students/{sid}/progress. */
export function fixtureProgress(): ProgressResponse {
  const s = load();
  const finding = fixtureAssignmentFinding();
  return {
    initial_evidence: fixtureEvidence(),
    initial_findings: finding ? [finding] : [],
    practised: s?.attempts ?? [],
    reflections: s?.reflection ? [{ module_id: s.reflection.module_id, concept_id: s.reflection.concept_id, text: s.reflection.text, recorded_at: s.reflection.recorded_at }] : [],
    reassessment: s?.reassessed ?? [],
    priorities: fixturePriorities().priorities,
  };
}
