// Step 3: what the PDF teaches. Concepts with evidence, terms table, dependency graph.
import { useId, useState } from "react";
import { createStudent, toCreateStudent, usingFixtures } from "../api/client";
import type { CourseConcept, CourseResponse, PageEvidence, StudentResponse } from "../api/course-types";
import { ConceptGraph } from "../components/ConceptGraph";
import { describeError } from "../lib/errors";
import type { Profile } from "../lib/profile";
import { usePrefs } from "../lib/prefs";

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** "Slide 23" when the slide number is known, else "Page 3". */
const where = (e: PageEvidence) => (e.source_slide != null ? `Slide ${e.source_slide}` : `Page ${e.pdf_page}`);

function Badge({ children, tone }: { children: string; tone: "primary" | "idle" | "ok" }) {
  const cls =
    tone === "primary" ? "border-primary bg-primary-soft text-ink"
    : tone === "ok" ? "border-ok-line bg-ok-bg text-ok-fg"
    : "border-idle-line bg-idle-bg text-idle-fg";
  return <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${cls}`}>{children}</span>;
}

function ConceptCard({ c, buildsOn }: { c: CourseConcept; buildsOn: string[] }) {
  return (
    <li className="rounded-lg border border-line bg-surface p-4">
      <h3 className="text-lg font-bold leading-tight">{c.label.de}</h3>
      <p className="text-sm text-muted">{c.label.en}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Badge tone={c.role === "taught" ? "primary" : "idle"}>{c.role === "taught" ? "Taught in the slides" : "Prerequisite"}</Badge>
        <Badge tone={c.origin === "explicit" ? "ok" : "idle"}>{c.origin === "explicit" ? "From the course" : "AI-inferred"}</Badge>
      </div>
      <p className="mt-3">{c.description}</p>
      {buildsOn.length > 0 && (
        <p className="mt-2 text-sm"><strong>Builds on:</strong> {buildsOn.join(", ")}</p>
      )}
      {c.evidence.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1 border-t border-line pt-3 text-sm">
          {c.evidence.map((e, i) => (
            <li key={i}><strong>{where(e)}:</strong> <span lang="de">{e.excerpt}</span></li>
          ))}
        </ul>
      )}
    </li>
  );
}

interface AnalysisProps {
  course: CourseResponse;
  profile: Profile;
  /** The student already created for THIS course, if any (so going back here never creates a duplicate). */
  student: StudentResponse | null;
  onStudent: (s: StudentResponse) => void;
  onContinue: () => void;
}

export function Analysis({ course, profile, student, onStudent, onContinue }: AnalysisProps) {
  const uid = useId();
  const { announce, textSize, highContrast } = usePrefs();
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  /** The one place a student is created: an explicit click, and only if none exists for this course. */
  async function startDiagnostic() {
    if (student) return onContinue();
    if (starting) return;
    setStarting(true); setStartError(null);
    try {
      const fontScale = [1, 1.18, 1.36][textSize];
      const created = await createStudent(toCreateStudent(course.course_id, profile, { fontScale, highContrast }), profile);
      onStudent(created);
      onContinue();
    } catch (e) {
      const m = describeError(e);
      setStartError(m); announce(m, "assertive");
      setStarting(false);
    }
  }

  const label = new Map(course.concepts.map((c) => [c.id, c.label.en]));
  const buildsOn = (id: string) => course.edges.filter((e) => e.target === id).map((e) => label.get(e.source) ?? e.source);
  const terms = course.terms; // CourseTerm[]: de, en, optional fr
  const hasFr = terms.some((t) => t.fr);

  return (
    <section aria-labelledby={`${uid}-h`}>
      <h1 id={`${uid}-h`} className="text-2xl font-bold break-words">{course.title}</h1>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        {course.analysis_source === "cached" ? (
          <Badge tone="idle">{`Cached analysis from ${when(course.analyzed_at)}`}</Badge>
        ) : course.analysis_source === "mock" ? (
          <Badge tone="idle">Sample data</Badge>
        ) : (
          <Badge tone="ok">{`Live analysis · ${when(course.analyzed_at)}`}</Badge>
        )}
        <Badge tone="idle">{`${course.page_count} PDF page${course.page_count === 1 ? "" : "s"}`}</Badge>
      </div>

      {usingFixtures && (
        <p className="mt-3 max-w-3xl rounded-md border-2 border-warn-line bg-warn-bg px-3 py-2 text-sm font-semibold text-warn-fg" role="note">
          Demo fixture — this is canned sample data, not a real analysis of your PDF.
        </p>
      )}

      <p className="mt-3 max-w-3xl text-muted">
        These are the concepts found in your PDF. Nothing has been assessed yet — the next steps will find out what you already know.
      </p>

      <div className="mt-4">
        <button
          type="button"
          onClick={startDiagnostic}
          disabled={starting}
          className="rounded-md bg-primary px-5 py-2.5 font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-60"
        >
          {student ? "Continue diagnostic" : starting ? "Starting…" : "Start diagnostic"}
        </button>
        {startError && <p className="mt-3 max-w-2xl rounded-md bg-danger-bg px-3 py-2 font-semibold text-danger-fg" role="alert">{startError}</p>}
      </div>

      <h2 className="mt-8 text-xl font-bold">Concepts</h2>
      {course.concepts.length === 0 && (
        <p className="mt-3 max-w-2xl text-muted">
          No concepts were found in this PDF. Try an excerpt with a few slides of one topic.
        </p>
      )}
      <ul className="mt-3 grid gap-4 md:grid-cols-2">
        {course.concepts.map((c) => (
          <ConceptCard key={c.id} c={c} buildsOn={buildsOn(c.id)} />
        ))}
      </ul>

      <h2 className="mt-8 text-xl font-bold">How the concepts depend on each other</h2>
      <p className="mt-1 text-sm text-muted">Arrows point from a prerequisite to the concept that builds on it.</p>
      <div className="mt-3">
        <ConceptGraph concepts={course.concepts} edges={course.edges} />
      </div>

      {terms.length > 0 && (
        <>
          <h2 className="mt-8 text-xl font-bold">Key terms</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full max-w-3xl border-collapse text-left">
              <caption className="sr-only">Key terms in German, English{hasFr ? " and French" : ""}</caption>
              <thead>
                <tr className="border-b-2 border-line">
                  <th scope="col" className="py-2 pr-4">Deutsch</th>
                  <th scope="col" className="py-2 pr-4">English</th>
                  {hasFr && <th scope="col" className="py-2">Français</th>}
                </tr>
              </thead>
              <tbody>
                {terms.map((t) => (
                  <tr key={t.de} className="border-b border-line">
                    <td className="py-2 pr-4 font-semibold" lang="de">{t.de}</td>
                    <td className="py-2 pr-4" lang="en">{t.en}</td>
                    {hasFr && <td className="py-2" lang="fr">{t.fr ?? "—"}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
