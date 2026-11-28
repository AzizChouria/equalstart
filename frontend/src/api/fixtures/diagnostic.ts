// FIXTURE — not real analysis
// A small stand-in for the backend's Java diagnostic (backend/app/diagnostics.py), so both demo paths can be
// clicked through without a server. The questions are copied from that file; the grading and the finding rules
// follow it. The real backend keeps answers private — they live here only because fixture mode has no server.
// State is kept in sessionStorage so a reload resumes the same fixture student.
import type {
  CourseQuestion, CourseSubmission, DiagnosticResult, GapFinding, PrioritiesResponse, Priority, StudentResponse,
} from "../course-types";
import type { Profile } from "../../lib/profile";
import { FIXTURE_COURSE } from "./course";
import { fixtureModuleId, fixtureReassessedStates } from "./learning";

export const FIXTURE_STUDENT_ID = "fixture-student";
const KEY = "equalstart.fixture.diagnostic.v1";

type Slot = "term" | "practical" | "term_fr" | "term_en" | "trace_fr" | "trace_en" | "condition" | "loop";
interface Item { lang: string; format: "choice" | "number"; prompt: string; choices?: string[]; expected: string | number; kind: "term" | "practical" | "followup"; concept: string }

const ASSIGNMENT_CONCEPT = "assignment";
const ITEMS: Record<Slot, Item> = {
  term: { lang: "de", format: "choice", kind: "term", concept: ASSIGNMENT_CONCEPT, prompt: "Welche Zeile ist eine **Zuweisung** in Java?", choices: ["A. `x = x + 1;`", "B. `x == 1`", "C. `x < 1`"], expected: "A" },
  practical: { lang: "en", format: "number", kind: "practical", concept: ASSIGNMENT_CONCEPT, prompt: "Start with `x = 5`. Run `x = x + 1;` and then `result = x * 2;`. What is `result`?", expected: 12 },
  term_fr: { lang: "fr", format: "choice", kind: "followup", concept: ASSIGNMENT_CONCEPT, prompt: "Quelle ligne est une **affectation** en Java ?", choices: ["A. `n > 3`", "B. `n == 3`", "C. `n = 3;`"], expected: "C" },
  term_en: { lang: "en", format: "choice", kind: "followup", concept: ASSIGNMENT_CONCEPT, prompt: "Which line **assigns a value** in Java?", choices: ["A. `n > 3`", "B. `n == 3`", "C. `n = 3;`"], expected: "C" },
  trace_fr: { lang: "fr", format: "number", kind: "followup", concept: ASSIGNMENT_CONCEPT, prompt: "Au début, `n` vaut 3. Après `n = n + 2;`, combien vaut `n` ?", expected: 5 },
  trace_en: { lang: "en", format: "number", kind: "followup", concept: ASSIGNMENT_CONCEPT, prompt: "Start with `n` equal to 3. What is its value after `n = n + 2;`?", expected: 5 },
  condition: { lang: "en", format: "number", kind: "practical", concept: "selection_if_else", prompt: "Start with `x = 3` and `y = 10`. If `x > y`, set `result = x - y`; otherwise set `result = y - x`. What is `result`?", expected: 7 },
  loop: { lang: "en", format: "number", kind: "practical", concept: "iteration_while", prompt: "Start with `x = 12` and `y = 8`. While `x != y`, subtract the smaller from the larger and store it in the larger variable. What is `x` when the loop stops?", expected: 4 },
};

interface Answered { slot: Slot; correct: boolean | null; response_id: string; context: string; at?: string }
interface State { support: "fr" | "en"; profile: Profile; courseId: string; answers: Answered[]; current: Slot | null; submissions: Record<string, DiagnosticResult> }

const load = (): State | null => {
  try { const raw = window.sessionStorage.getItem(KEY); return raw ? (JSON.parse(raw) as State) : null; } catch { return null; }
};
const save = (s: State) => { try { window.sessionStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ } };

/** Same order as the backend: term, practical, a translated/trace follow-up for each miss, then condition and loop. */
function nextSlot(s: Pick<State, "answers" | "support">): Slot | null {
  const out = Object.fromEntries(s.answers.map((a) => [a.slot, a.correct])) as Partial<Record<Slot, boolean | null>>;
  const slots: Slot[] = ["term", "practical"];
  if ("term" in out && out.term !== true) slots.push(`term_${s.support}` as Slot);
  if ("practical" in out && out.practical !== true) slots.push(`trace_${s.support}` as Slot);
  slots.push("condition", "loop");
  return slots.find((name) => !(name in out)) ?? null;
}

const toQuestion = (slot: Slot): CourseQuestion => {
  const it = ITEMS[slot];
  return {
    question_id: `fixture-q-${slot}`, concept_id: it.concept, kind: it.kind, prompt_md: it.prompt,
    answer_format: it.format, choices: it.choices ?? null, lang: it.lang,
  };
};

const CONTEXT: Record<Slot, string> = {
  term: "German terminology", practical: "Java assignment trace", term_fr: "FR terminology follow-up", term_en: "EN terminology follow-up",
  trace_fr: "FR trace follow-up", trace_en: "EN trace follow-up", condition: "Conditional branch trace", loop: "While-loop trace",
};

function grade(it: Item, answer: unknown): boolean | null {
  if (it.format === "number") {
    const n = typeof answer === "number" ? answer : typeof answer === "string" && /^[+-]?\d{1,12}(\.0+)?$/.test(answer.trim()) ? Number(answer) : NaN;
    return Number.isFinite(n) ? n === it.expected : null;
  }
  if (typeof answer !== "string") return null;
  const a = answer.trim().toUpperCase();
  const choice = it.choices!.find((c) => a === c[0] || a === c.toUpperCase());
  return choice ? choice[0] === it.expected : null;
}

const OBSERVATION = { true: "Answered correctly", false: "Answer differed from the expected result", null: "The response could not be graded" };

/** Gap classification, as in the backend: needs the term and practical answers AND a follow-up for each miss. */
function assignmentFinding(answers: Answered[]): GapFinding | null {
  const bySlot: Record<string, boolean | null> = {};
  for (const a of answers.filter((x) => ITEMS[x.slot].concept === ASSIGNMENT_CONCEPT)) {
    bySlot[a.slot.startsWith("term_") ? "translated" : a.slot.startsWith("trace_") ? "trace" : a.slot] = a.correct;
  }
  if (!("term" in bySlot && "practical" in bySlot)) return null;
  const { term, practical } = bySlot;
  if (term === true && practical === true) return null;
  if ((term !== true && !("translated" in bySlot)) || (practical !== true && !("trace" in bySlot))) return null;
  const termSignal = term === false && bySlot.translated === true;
  const conceptSignal = practical === false && bySlot.trace === false;
  const gap_type = conceptSignal ? (termSignal ? "mixed" : "concept") : termSignal && practical === true ? "terminology" : "uncertain";
  return {
    concept_id: ASSIGNMENT_CONCEPT,
    gap_type,
    evidence: answers
      .filter((a) => ITEMS[a.slot].concept === ASSIGNMENT_CONCEPT)
      .map((a) => ({ response_id: a.response_id, question_id: `fixture-q-${a.slot}`, observation: `${CONTEXT[a.slot]}: ${OBSERVATION[String(a.correct) as "true" | "false" | "null"]}` })),
  };
}

function conceptStates(answers: Answered[], finding: GapFinding | null): DiagnosticResult["concept_states"] {
  return FIXTURE_COURSE.concepts.map((c) => {
    const probe = answers.find((a) => ITEMS[a.slot].concept === c.id && ["practical", "condition", "loop"].includes(a.slot));
    let state: "not_assessed" | "demonstrated" | "needs_practice" = probe?.correct === true ? "demonstrated" : probe?.correct === false ? "needs_practice" : "not_assessed";
    if (finding && c.id === ASSIGNMENT_CONCEPT && ["terminology", "mixed", "concept"].includes(finding.gap_type)) state = "needs_practice";
    return { concept_id: c.id, state };
  });
}

const FEEDBACK = {
  true: "Your answer matches the expected result.",
  false: "Your answer differs from the expected result. Think through each step and the current variable values.",
  null: "I couldn't grade that answer. There isn't enough evidence from this response alone.",
};

const toStudent = (s: State): StudentResponse => ({
  student_id: FIXTURE_STUDENT_ID,
  course_id: s.courseId,
  background: s.profile.background,
  programming_languages: s.profile.programmingLanguages,
  spoken_languages: s.profile.spokenLanguages,
  explanation_lang: s.profile.explanationLang,
  phase: s.current ? "diagnostic" : "learning",
  current_question: s.current ? toQuestion(s.current) : null,
  current_module_id: fixtureModuleId(),
});

const startState = (courseId: string, profile: Profile): State => {
  const s: State = { support: profile.explanationLang === "fr" ? "fr" : "en", profile, courseId, answers: [], current: "term", submissions: {} };
  save(s);
  try { window.sessionStorage.removeItem("equalstart.fixture.module.v1"); } catch { /* ignore */ } // a new student starts without a module
  return s;
};

/** POST /students: start a fresh fixture diagnostic. */
export function fixtureCreateStudent(courseId: string, profile: Profile): StudentResponse {
  return toStudent(startState(courseId, profile));
}

/** GET /students/{sid}: resume (or start fresh if nothing was stored, e.g. a new tab). */
export function fixtureGetStudent(courseId: string, profile: Profile): StudentResponse {
  return toStudent(load() ?? startState(courseId, profile));
}

/** POST /diagnostic/next: the persisted unanswered question, or null when the diagnostic is finished. */
export function fixtureNext(): CourseQuestion | null {
  const s = load();
  return s?.current ? toQuestion(s.current) : null;
}

/** POST /diagnostic/answer. Throws a plain Error with `code` for the client to wrap. */
export function fixtureAnswer(sub: CourseSubmission): DiagnosticResult {
  const s = load();
  const replay = s?.submissions[sub.submission_id];
  if (replay) return replay; // same submission_id → the original result, like the backend
  if (!s || !s.current) throw Object.assign(new Error("There is no active diagnostic question."), { status: 409, code: "invalid_phase" });
  if (sub.question_id !== `fixture-q-${s.current}`) throw Object.assign(new Error("This question is not active for this student."), { status: 409, code: "invalid_question" });
  const correct = grade(ITEMS[s.current], sub.answer);
  const response_id = `fixture-r-${s.answers.length + 1}`;
  s.answers.push({ slot: s.current, correct, response_id, context: CONTEXT[s.current], at: new Date().toISOString() });
  s.current = nextSlot(s);
  save(s);
  const finding = assignmentFinding(s.answers);
  const result: DiagnosticResult = {
    response_id,
    correct,
    feedback_md: FEEDBACK[String(correct) as "true" | "false" | "null"],
    concept_states: conceptStates(s.answers, finding),
    finding,
  };
  s.submissions[sub.submission_id] = result;
  save(s);
  return result;
}

/** GET /priorities: concepts that need practice, in dependency order (prerequisites first), with the
 *  demonstrated direct prerequisites each one builds on. Same rules as the backend. */
export function fixturePriorities(): PrioritiesResponse {
  const s = load();
  if (!s) return { graph: { nodes: conceptStates([], null) }, priorities: [] };
  const finding = assignmentFinding(s.answers);
  const reassessed = fixtureReassessedStates();
  const nodes = conceptStates(s.answers, finding).map((n) => ({ ...n, state: reassessed[n.concept_id] ?? n.state }));
  const prereqs: Record<string, string[]> = Object.fromEntries(FIXTURE_COURSE.concepts.map((c) => [c.id, [] as string[]]));
  for (const e of FIXTURE_COURSE.edges) prereqs[e.target].push(e.source);
  const demonstrated = new Set(nodes.filter((n) => n.state === "demonstrated").map((n) => n.concept_id));
  const needs = new Set(nodes.filter((n) => n.state === "needs_practice").map((n) => n.concept_id));
  // Topological order (prerequisites first), restricted to concepts that need practice.
  const order: string[] = [];
  const seen = new Set<string>();
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    prereqs[id].forEach(visit);
    order.push(id);
  };
  FIXTURE_COURSE.concepts.forEach((c) => visit(c.id));
  const knowsPascal = s.profile.programmingLanguages.some((l) => l.trim().toLowerCase() === "pascal");
  const priorities: Priority[] = order
    .filter((id) => needs.has(id))
    .map((id, i) => ({
      concept_id: id,
      order: i + 1,
      why_md:
        finding?.concept_id === id && finding.gap_type === "terminology"
          ? "You traced the update correctly. Focus on the course's assignment terminology and Java notation." + (knowsPascal ? " Compare Pascal’s `:=` with Java’s `=`." : "")
          : "Practise this course concept using short traces and explain how each step changes the result.",
      builds_on: prereqs[id].filter((d) => demonstrated.has(d)),
    }));
  return { graph: { nodes }, priorities };
}

/** The assignment finding's gap type for the stored fixture student, or null if there is no finding yet. */
export function fixtureAssignmentGap(): GapFinding["gap_type"] | null {
  const s = load();
  return s ? assignmentFinding(s.answers)?.gap_type ?? null : null;
}

/** The recorded diagnostic answers, as `initial_evidence` in GET /progress. */
export function fixtureEvidence(): { response_id: string; question_id: string; concept_id: string; correct: boolean | null; recorded_at: string }[] {
  const s = load();
  return (s?.answers ?? []).map((a) => ({
    response_id: a.response_id, question_id: `fixture-q-${a.slot}`, concept_id: ITEMS[a.slot].concept,
    correct: a.correct, recorded_at: a.at ?? new Date(0).toISOString(),
  }));
}
