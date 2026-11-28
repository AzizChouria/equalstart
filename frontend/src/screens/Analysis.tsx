// Step 3: what the PDF teaches. Concepts with evidence, terms table, dependency graph.
import { useId, useState } from "react";
import { createStudent, toCreateStudent, usingFixtures } from "../api/client";
import type { CourseConcept, CourseResponse, PageEvidence, StudentResponse } from "../api/course-types";
import { ConceptGraph } from "../components/ConceptGraph";
import { describeError } from "../lib/errors";
import type { Profile } from "../lib/profile";
import { usePrefs } from "../lib/prefs";
import { h1, h2, lead, panel } from "../lib/ui";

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

/** "Slides 22–23" / "Slide 20" / "Page 3" for the card's tab. */
function slideTab(ev: PageEvidence[]): string {
  const slides = ev.map((e) => e.source_slide).filter((n): n is number => n != null);
  if (slides.length) {
    const lo = Math.min(...slides), hi = Math.max(...slides);
    return lo === hi ? `Slide ${lo}` : `Slides ${lo}–${hi}`;
  }
  return ev.length ? `Page ${ev[0].pdf_page}` : "";
}

function ConceptCard({ c, buildsOn }: { c: CourseConcept; buildsOn: string[] }) {
  const tab = slideTab(c.evidence);
  return (
    <li className="relative min-w-0 pt-4">
      {/* The tab: where in the slides this concept lives (or that it is a prerequisite the AI inferred). */}
      <span className={`absolute left-5 top-0 rounded-t-lg px-3 py-1 font-mono text-xs font-bold ${tab ? "bg-band text-band-fg" : "border border-b-0 border-line bg-idle-bg text-idle-fg"}`}>
        {tab || "Prerequisite"}
      </span>
      <div className={`h-full ${panel}`}>
        <h3 lang="de" className="font-display text-2xl font-bold leading-tight break-words hyphens-auto">{c.label.de}</h3>
        <p className="text-muted">{c.label.en}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge tone={c.role === "taught" ? "primary" : "idle"}>{c.role === "taught" ? "Taught in the slides" : "Prerequisite"}</Badge>
          <Badge tone={c.origin === "explicit" ? "ok" : "idle"}>{c.origin === "explicit" ? "From the course" : "AI-inferred"}</Badge>
        </div>
        <p className="mt-4">{c.description}</p>
        {buildsOn.length > 0 && <p className="mt-2 text-sm"><strong>Builds on:</strong> {buildsOn.join(", ")}</p>}
        {c.evidence.length > 0 && (
          <ul className="mt-4 flex flex-col gap-2">
            {c.evidence.map((e, i) => (
              <li key={i} className="rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm">
                <strong className="font-mono text-xs">{where(e)}:</strong> <span lang="de" className="italic">“{e.excerpt}”</span>
              </li>
            ))}
          </ul>
        )}
      </div>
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
      <div className="flex flex-wrap items-center gap-2">
        {course.analysis_source === "cached" ? (
          <Badge tone="idle">{`Cached analysis from ${when(course.analyzed_at)}`}</Badge>
        ) : course.analysis_source === "mock" ? (
          <Badge tone="idle">Sample data</Badge>
        ) : (
          <Badge tone="ok">{`Live analysis · ${when(course.analyzed_at)}`}</Badge>
        )}
        <Badge tone="idle">{`${course.page_count} PDF page${course.page_count === 1 ? "" : "s"}`}</Badge>
      </div>
      <h1 id={`${uid}-h`} className={`mt-4 ${h1} break-words`}>{course.title}</h1>
      <p className={lead}>
        {course.concepts.length} concept{course.concepts.length === 1 ? "" : "s"} found in your PDF. The ones taught in it carry the slide they come from.
        Nothing has been assessed yet — that's next.
      </p>

      {usingFixtures && (
        <p className="mt-4 max-w-3xl rounded-xl border-2 border-warn-line bg-warn-bg px-3 py-2 text-sm font-semibold text-warn-fg" role="note">
          Demo fixture — this is canned sample data, not a real analysis of your PDF.
        </p>
      )}

      <div className="on-band mt-8 flex flex-wrap items-center justify-between gap-5 rounded-3xl bg-band p-6 text-band-fg sm:p-8">
        <div className="min-w-0 max-w-xl">
          <p className="font-display text-2xl font-bold leading-snug">
            {student ? "Your check is in progress." : "Find out what you already know."}
          </p>
          <p className="mt-1 text-band-muted">
            {student ? "Pick up where you left off." : "A few short questions — some in another language, to tell a wording gap from a concept gap."}
          </p>
        </div>
        <button type="button" onClick={startDiagnostic} disabled={starting}
          className="inline-flex min-h-12 items-center justify-center rounded-xl bg-band-fg px-6 font-semibold text-band transition-transform duration-150 enabled:hover:-translate-y-0.5 disabled:opacity-60">
          {student ? "Continue diagnostic" : starting ? "Starting…" : "Start diagnostic"}
        </button>
        {startError && <p className="w-full rounded-xl border border-danger-fg bg-danger-bg px-3 py-2 font-semibold text-danger-fg" role="alert">{startError}</p>}
      </div>

      <h2 className={`mt-14 ${h2} !text-3xl`}>Concepts</h2>
      {course.concepts.length === 0 && (
        <p className="mt-3 max-w-2xl text-muted">No concepts were found in this PDF. Try an excerpt with a few slides of one topic.</p>
      )}
      <ul className="mt-6 grid gap-6 md:grid-cols-2">
        {course.concepts.map((c) => <ConceptCard key={c.id} c={c} buildsOn={buildsOn(c.id)} />)}
      </ul>

      {terms.length > 0 && (
        <>
          <h2 className={`mt-14 ${h2} !text-3xl`}>The words that matter</h2>
          <p className="mt-2 max-w-prose text-muted">The course's terms side by side, so a word you know in one language opens the others.</p>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label={`Key terms in German, English${hasFr ? " and French" : ""}`}>
            {terms.map((t) => (
              <li key={t.de} className={`${panel} !p-5`}>
                <p lang="de" className="font-display text-2xl font-bold break-words hyphens-auto">{t.de}</p>
                <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                  <dt className="rounded-md bg-primary-soft px-1.5 font-mono text-xs font-bold leading-6 text-primary"><abbr title="English">EN</abbr></dt>
                  <dd lang="en">{t.en}</dd>
                  {hasFr && <>
                    <dt className="rounded-md bg-primary-soft px-1.5 font-mono text-xs font-bold leading-6 text-primary"><abbr title="Français">FR</abbr></dt>
                    <dd lang="fr">{t.fr ?? "—"}</dd>
                  </>}
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2 className={`mt-14 ${h2} !text-3xl`}>How the concepts connect</h2>
      <p className="mt-2 max-w-prose text-muted">Arrows point from a prerequisite to the concept that builds on it.</p>
      <div className="mt-6">
        <ConceptGraph concepts={course.concepts} edges={course.edges} />
      </div>
    </section>
  );
}
