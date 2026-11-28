// FIXTURE — not real analysis
// Canned CourseAnalysis for the demo excerpt: TUM "Informatik 1", WS 2020/21, Prof. Helmut Seidl
// (slides 20, 22, 23, 28, 32, 33 → PDF pages 1–6). Used only when VITE_FIXTURES=1 (see ../client.ts).
//
// Excerpts are verbatim from the slides (whitespace-normalised; line breaks joined). Checked against
// demo/java_course_excerpt.pdf. Concept descriptions, edges and the FR terms are hand-written fixture data.
import type { CourseResponse } from "../course-types";
import type { TermFr } from "../extra-types";

// analysis_source "mock" = sample data (the real backend never produces it for courses).
export const FIXTURE_COURSE: CourseResponse & { terms: TermFr[] } = {
  course_id: "fixture-informatik1-excerpt",
  document_sha256: "fixture-not-a-real-hash",
  page_count: 6,
  analysis_source: "mock",
  analyzed_at: "2026-11-28T10:00:00Z",
  session_cost_eur: 0,
  title: "Informatik 1 — Grundlagen (Auszug)",
  concepts: [
    {
      id: "variables_declaration",
      label: { de: "Variablen", en: "Variables and declaration" },
      description: "A variable is declared with a type before it is used; it holds a value that can change.",
      role: "taught", origin: "explicit",
      evidence: [{ pdf_page: 1, source_slide: 20, excerpt: "Variablen müssen erst einmal eingeführt, d.h. deklariert werden." }],
    },
    {
      id: "assignment",
      label: { de: "Zuweisung", en: "Assignment" },
      description: "An assignment stores the value of an expression in a variable. Java writes it with “=”, not Pascal's “:=”.",
      role: "taught", origin: "explicit",
      evidence: [
        { pdf_page: 2, source_slide: 22, excerpt: "Die wichtigste Operation ist die Zuweisung." },
        { pdf_page: 3, source_slide: 23, excerpt: "Java bezeichnet die Zuweisung mit “=”anstelle von “:=” (Erbschaft von C ...)" },
      ],
    },
    {
      id: "selection_if_else",
      label: { de: "Selektion (bedingte Auswahl)", en: "Selection (if/else)" },
      description: "if/else runs one of two statements depending on a condition.",
      role: "taught", origin: "explicit",
      evidence: [{ pdf_page: 4, source_slide: 28, excerpt: "Ist sie nicht erfüllt, wird die Operation nach dem else ausgeführt." }],
    },
    {
      id: "iteration_while",
      label: { de: "Iteration (wiederholte Ausführung)", en: "Iteration (while loop)" },
      description: "A while loop repeats its body as long as its condition holds; tracing it means following the variable values step by step.",
      role: "taught", origin: "explicit",
      evidence: [
        { pdf_page: 5, source_slide: 32, excerpt: "Iteration (wiederholte Ausführung)" },
        { pdf_page: 6, source_slide: 33, excerpt: "Ist sie erfüllt, wird der Rumpf des while-Statements ausgeführt." },
      ],
    },
    {
      id: "integer_arithmetic",
      label: { de: "Ganzzahl-Arithmetik", en: "Integer arithmetic" },
      description: "Computing with whole numbers (+, −, *, /, %), including integer division.",
      role: "prerequisite", origin: "inferred", evidence: [],
    },
    {
      id: "comparison_operators",
      label: { de: "Vergleichsoperatoren", en: "Comparison operators" },
      description: "Operators such as ==, !=, <, <= that produce true or false and drive conditions.",
      role: "prerequisite", origin: "inferred", evidence: [],
    },
  ],
  edges: [
    { source: "variables_declaration", target: "assignment" },
    { source: "integer_arithmetic", target: "assignment" },
    { source: "assignment", target: "selection_if_else" },
    { source: "comparison_operators", target: "selection_if_else" },
    { source: "assignment", target: "iteration_while" },
    { source: "comparison_operators", target: "iteration_while" },
  ],
  terms: [
    { de: "Zuweisung", en: "assignment", fr: "affectation" },
    { de: "Bedingung", en: "condition", fr: "condition" },
    { de: "Rumpf", en: "body", fr: "corps" },
    { de: "Deklaration", en: "declaration", fr: "déclaration" },
    { de: "Iteration", en: "loop", fr: "boucle" },
  ],
};
