// FIXTURE — not real analysis
// One canned diagnostic question about the slide-32 loop (informatik 1, MiniJava) and canned feedback.
// The real backend never sends answers to the client; this lives here only because fixture mode has no server.
// Fixture trigger: answering 99 returns correct: null (to exercise the "couldn't evaluate" state).
import type { CourseQuestion, DiagnosticResult } from "../course-types";
import type { AnswerValue } from "../types";

export const FIXTURE_QUESTION: CourseQuestion = {
  question_id: "fixture-q-loop-trace",
  concept_id: "iteration_while",
  kind: "practical",
  lang: "en",
  prompt_md:
    "Here is the program from slide 32:\n\n```\nint x, y;\nx = readInt();\ny = readInt();\nwhile (x != y)\n    if (x < y)\n        y = y - x;\n    else\n        x = x - y;\nwrite(x);\n```\n\n" +
    "Suppose the input is **x = 12** and **y = 8**. What number does `write(x)` print?",
  answer_format: "number",
  choices: null,
};

const CORRECT = 4; // 12,8 → x=4,y=8 → x=4,y=4 → prints 4

/** Canned result for the fixture question. */
export function fixtureResult(answer: AnswerValue): DiagnosticResult {
  const n = typeof answer === "number" ? answer : Number(answer);
  const base = { response_id: "fixture-r-1", concept_states: [{ concept_id: "iteration_while", state: "not_assessed" as const }] };
  if (n === 99) {
    return { ...base, correct: null, feedback_md: "We couldn't evaluate that answer." };
  }
  if (n === CORRECT) {
    return { ...base, correct: true, feedback_md: "Yes — the loop keeps subtracting the smaller number from the larger one until both are equal, and that value is printed." };
  }
  return {
    ...base,
    correct: false,
    feedback_md: "Not quite. Follow the variables step by step: after each pass through the loop, write down the new values of `x` and `y`, then check the condition `x != y` again.",
  };
}
