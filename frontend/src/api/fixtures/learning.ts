// FIXTURE — not real analysis
// Stand-in for the backend's learning module (backend/app/learning.py), practice phase only for now:
// explanation, worked example, one practice question and three progressive hints. Texts and answers are
// copied from that file; the real backend keeps answers private. State lives in sessionStorage.
import type { CourseQuestion, CourseSubmission, ModuleAttemptResult, ModuleResponse } from "../course-types";
import { FIXTURE_STUDENT_ID, fixtureAssignmentGap, fixturePriorities } from "./diagnostic";

const KEY = "equalstart.fixture.module.v1";

type Activity = "assignment" | "terminology" | "condition" | "loop";
const ACTIVITIES: Record<Activity, { explanation: string; example: string; practice: [string, number]; hints: [string, string, string] }> = {
  assignment: {
    explanation: "Java evaluates the right-hand side first, then stores the result in the variable on the left.",
    example: "With `n = 2`, the statement `n = n + 1;` reads 2, adds 1 and stores 3 back in `n`.",
    practice: ["Start with `x = 4`. Run `x = x + 3;` then `y = x - 2;`. What is `y`?", 5],
    hints: ["Read the right-hand side with the old value before updating the variable.", "Write the variable's value after each line. Read the next line using that new value.", "Keep a separate column for each variable. A line changes only the variable on its left."],
  },
  terminology: {
    explanation: "German **Zuweisung** and French **affectation** both mean assignment. Pascal uses `:=`; Java uses `=`. Java tests equality with `==`.",
    example: "Pascal's `n := n + 1;` and Java's `n = n + 1;` both increase and store the value of `n`.",
    practice: ["Start with `n = 6`. Read the Java assignment (Zuweisung) `n = n - 2;`. What value is now stored in `n`?", 4],
    hints: ["Recall what Pascal's `:=` does before reading the Java symbol.", "Find the variable on the left. Work out the expression on the right using its previous value.", "Explain the right-hand expression and the store operation as two separate steps."],
  },
  condition: {
    explanation: "An if/else evaluates one condition and executes exactly one branch.",
    example: "If `k = -1`, the condition `k > 0` is false, so Java executes the else branch.",
    practice: ["Start with `x = 9`. If `x > 4`, set `y = x - 3`; otherwise set `y = x + 3`. What is `y`?", 6],
    hints: ["Evaluate the comparison first.", "Choose one branch based on that truth value.", "Only compute the expression inside the chosen branch."],
  },
  loop: {
    explanation: "A while loop checks its condition before each iteration, including the first one.",
    example: "With `n = 5`, the loop `while (n > 3) { n = n - 1; }` checks 5, then 4, then 3 and stops.",
    practice: ["Start with `x = 10` and `y = 4`. While `x != y`, replace the larger with the larger minus the smaller. What is `x` at the end?", 2],
    hints: ["Start a table with columns for `x` and `y`.", "At each iteration, change only the larger value, then recheck `x != y`.", "Stop as soon as the two values are equal. Read the last value in the `x` column."],
  },
};

interface State {
  id: string; conceptId: string; activity: Activity; phase: ModuleResponse["phase"]; hintsUsed: number;
  requests: Record<string, { action: string; input: unknown; response: unknown }>;
}
const load = (): State | null => { try { const r = window.sessionStorage.getItem(KEY); return r ? (JSON.parse(r) as State) : null; } catch { return null; } };
const save = (s: State) => { try { window.sessionStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ } };
const fail = (status: number, code: string, message: string) => Object.assign(new Error(message), { status, code });

const question = (): CourseQuestion => ({
  question_id: "fixture-m-practice", concept_id: "", kind: "practical", prompt_md: "", answer_format: "number", choices: null, lang: "en",
});

const toModule = (s: State): ModuleResponse => {
  const a = ACTIVITIES[s.activity];
  return {
    module_id: s.id, student_id: FIXTURE_STUDENT_ID, concept_id: s.conceptId, phase: s.phase,
    explanation_md: a.explanation, example_md: a.example,
    challenge: { ...question(), concept_id: s.conceptId, prompt_md: a.practice[0] },
    hints_used: s.hintsUsed, reassessment: null,
  };
};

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
    conceptId === "assignment" ? (fixtureAssignmentGap() === "terminology" ? "terminology" : "assignment")
    : conceptId === "selection_if_else" ? "condition"
    : conceptId === "iteration_while" ? "loop" : null;
  if (!activity) throw fail(422, "module_unavailable", "Choose an assessed concept listed in your priorities.");
  const s: State = { id: `fixture-m-${submissionId.slice(0, 8)}`, conceptId, activity, phase: "practice", hintsUsed: 0, requests: {} };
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
  const result: ModuleAttemptResult = { correct, feedback_md: feedback, hint_md: hint, hints_used: s.hintsUsed, next: s.phase === "reflect" ? "reflect" : "retry" };
  s.requests[sub.submission_id] = { action: "attempt", input: sub, response: result };
  save(s);
  return result;
}
