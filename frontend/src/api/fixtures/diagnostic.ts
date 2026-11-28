// FIXTURE — not real analysis
// Mirrors the first question the real backend serves (diagnostics.py, slot "term"): the German
// "Zuweisung" choice question. Canned student + canned feedback; the real backend keeps answers private.
// Fixture-only: grading lives here because fixture mode has no server.
import type { CourseQuestion, CourseSubmission, DiagnosticResult, StudentResponse } from "../course-types";
import type { Profile } from "../../lib/profile";

export const FIXTURE_STUDENT_ID = "fixture-student";

export const FIXTURE_QUESTION: CourseQuestion = {
  question_id: "fixture-q-term-zuweisung",
  concept_id: "assignment",
  kind: "term",
  lang: "de",
  prompt_md: "Welche Zeile ist eine **Zuweisung** in Java?",
  answer_format: "choice",
  choices: ["A. `x = x + 1;`", "B. `x == 1`", "C. `x < 1`"],
};
const CORRECT_LETTER = "A";

/** Canned POST /students response (phase diagnostic, first question attached). */
export function fixtureStudent(courseId: string, profile: Profile): StudentResponse {
  return {
    student_id: FIXTURE_STUDENT_ID,
    course_id: courseId,
    background: profile.background,
    programming_languages: profile.programmingLanguages,
    spoken_languages: profile.spokenLanguages,
    explanation_lang: profile.explanationLang,
    phase: "diagnostic",
    current_question: FIXTURE_QUESTION,
    current_module_id: null,
  };
}

const FEEDBACK = {
  true: "Your answer matches the expected result.",
  false: "Your answer differs from the expected result. Think through each step and the current variable values.",
  null: "I couldn't grade that answer. There isn't enough evidence from this response alone.",
};

/** Canned POST /diagnostic/answer result. */
export function fixtureResult(sub: CourseSubmission): DiagnosticResult {
  const a = typeof sub.answer === "string" ? sub.answer.trim().toUpperCase() : null;
  const known = FIXTURE_QUESTION.choices!.map((c) => c[0]);
  const correct = a !== null && known.includes(a[0]) ? a[0] === CORRECT_LETTER : null;
  return {
    response_id: "fixture-r-1",
    correct,
    feedback_md: FEEDBACK[String(correct) as "true" | "false" | "null"],
    concept_states: [{ concept_id: "assignment", state: "not_assessed" }],
    finding: null,
  };
}
