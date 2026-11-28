import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, answerMentorQuestion, attachMentorMaterial, buildMentorCheck, createMentorRun, getCourse, getMentorRun } from "../api/client";
import type { CourseConcept, CourseResponse, MentorQuestionId, MentorRun } from "../api/course-types";
import { ConceptGraph } from "../components/ConceptGraph";
import type { ConceptStateName } from "../lib/conceptState";
import { btnPrimary, btnSecondary, field, h1, h2, lead, panel } from "../lib/ui";
import { Upload } from "./Upload";

const KEY = "equalstart.mentor.run";

const checkpoints: Record<MentorQuestionId, string> = {
  foundation: "Target-relevant foundation",
  transfer: "Apply it in the target course",
  practice: "Bridge practice",
  reassessment: "Fresh transfer check",
};

function graphNode(id: string, label: string, role: CourseConcept["role"]): CourseConcept {
  return { id, label: { en: label, de: "" }, description: "", role, origin: "inferred", evidence: [] };
}

function MentorGraph({ run }: { run: MentorRun }) {
  const transfer = run.evidence.find((entry) => entry.question_id === "transfer");
  const fresh = run.evidence.find((entry) => entry.question_id === "reassessment");
  const passed = fresh?.correct ?? transfer?.correct;
  const foundation = run.evidence.find((entry) => entry.question_id === "foundation");
  const state: ConceptStateName = passed === undefined ? "not_assessed"
    : passed && foundation?.correct ? "demonstrated" : "needs_practice";
  const milestones: Record<string, string> = { target: "Overall readiness unassessed" };
  const concepts = run.prerequisites.map((p, index) => {
    const id = `prerequisite-${index}`;
    milestones[id] = index === run.assessment_index && transfer
      ? passed && !foundation?.correct ? "Review prior knowledge" : `Sampled transfer · ${passed ? "passed" : "needs practice"}`
      : "No assessment evidence yet";
    return graphNode(id, p.subject, "prerequisite");
  });
  return (
    <section aria-labelledby="mentor-graph" className="mt-8">
      <h2 id="mentor-graph" className={h2}>Your readiness graph</h2>
      <p className="mb-3 mt-2 text-muted">Each arrow points from a prerequisite to your target. Results apply to the skill sampled by the questions.</p>
      <ConceptGraph concepts={[...concepts, graphNode("target", run.subject, "taught")]}
        edges={concepts.map(({ id }) => ({ source: id, target: "target" }))}
        states={run.assessment_index === null ? {} : { [`prerequisite-${run.assessment_index}`]: state }} milestones={milestones} />
    </section>
  );
}

export function Mentor() {
  const [subject, setSubject] = useState("");
  const [run, setRun] = useState<MentorRun | null>(null);
  const [savedId, setSavedId] = useState(() => sessionStorage.getItem(KEY));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [uploadIndex, setUploadIndex] = useState<number | null>(null);
  const [material, setMaterial] = useState<CourseResponse | null>(null);
  const uploadToken = useRef(0);
  const uploadIndexToken = uploadToken.current;
  const question = run?.question;

  useEffect(() => {
    if (!savedId || run?.id === savedId) return;
    let active = true;
    void getMentorRun(savedId).then((result) => {
      if (active) setRun(result);
    }).catch((e) => {
      if (!active) return;
      setError(e instanceof Error ? e.message : "Could not resume the mentor.");
      if (e instanceof ApiError && e.status === 404) {
        sessionStorage.removeItem(KEY);
        setSavedId(null);
      }
    });
    return () => { active = false; };
  }, [savedId, run?.id, attempt]);

  function reset() {
    sessionStorage.removeItem(KEY);
    setRun(null); setSavedId(null); setChoice(null); setError(""); setMaterial(null); setSubject("");
  }

  async function update(action: () => Promise<MentorRun>) {
    setBusy(true); setError("");
    try {
      const result = await action();
      sessionStorage.setItem(KEY, result.id);
      setSavedId(result.id);
      setRun(result);
      setChoice(null);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "The mentor could not complete that step.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function showMaterial(id: string) {
    setBusy(true); setError("");
    try { setMaterial(await getCourse(id)); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not open the saved material."); }
    finally { setBusy(false); }
  }

  function submitGoal(event: FormEvent) {
    event.preventDefault();
    if (subject.trim().length >= 2 && !busy) void update(() => createMentorRun(subject));
  }

  if (savedId && !run) return (
    <div>
      <h1 className={h1}>Readiness mentor</h1>
      {error ? (
        <>
          <p className="mt-3 text-danger-fg" role="alert">{error}</p>
          <button type="button" className={`mt-3 ${btnPrimary}`} onClick={() => { setError(""); setAttempt(attempt + 1); }}>Resume plan</button>
          <button type="button" className={`ml-2 mt-3 ${btnSecondary}`} onClick={reset}>Start a new plan</button>
        </>
      ) : <p className="mt-3 text-muted" role="status">Resuming your plan…</p>}
    </div>
  );

  if (!run) return (
    <section className="mx-auto max-w-2xl">
      <h1 className={h1}>What do you want to learn?</h1>
      <p className={lead}>Tell your mentor the course or subject you want to start. See which foundations matter and where to check your readiness.</p>
      <form className={`mt-7 ${panel}`} onSubmit={submitGoal}>
        <label htmlFor="target-subject" className="font-semibold">Target subject</label>
        <input id="target-subject" maxLength={120} minLength={2} required autoComplete="off" value={subject}
          onChange={(e) => setSubject(e.target.value)} disabled={busy} className={`mt-2 ${field}`} placeholder="e.g. Machine learning" />
        <div className="my-4 flex flex-wrap gap-2">
          {["Machine learning", "Java"].map((example) => (
            <button key={example} type="button" className={btnSecondary} disabled={busy} onClick={() => setSubject(example)}>{example}</button>
          ))}
        </div>
        <button type="submit" disabled={busy || subject.trim().length < 2} className={btnPrimary}>{busy ? "Finding prerequisites…" : "Find my prerequisites"}</button>
        {error && <p className="mt-3 text-danger-fg" role="alert">{error}</p>}
      </form>
      <a href="#/onboarding" className="mt-5 inline-block font-semibold text-primary underline">Open the Java course-material demo</a>
    </section>
  );

  if (uploadIndex !== null) return (
    <div>
      <button type="button" disabled={busy} className={`mb-5 ${btnSecondary}`} onClick={() => { uploadToken.current++; setUploadIndex(null); }}>Back to my readiness plan</button>
      <Upload focus={{ target: run.subject, prerequisite: run.prerequisites[uploadIndex].subject,
        reason: run.prerequisites[uploadIndex].reason, searchTerms: run.prerequisites[uploadIndex].search_terms }} onCourse={async (course) => {
        if (uploadToken.current !== uploadIndexToken) return;
        if (await update(() => attachMentorMaterial(run.id, uploadIndex, course.course_id))) setMaterial(course);
        setUploadIndex(null);
      }} />
    </div>
  );

  const foundation = run.evidence.find((entry) => entry.question_id === "foundation");
  const transfer = run.evidence.find((entry) => entry.question_id === "transfer");
  return (
    <section>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className={h1}>Get ready for {run.subject}</h1>
          <p className={lead}>{run.source === "reviewed" ? "Reviewed demo plan" : "AI-suggested prerequisites · check them against your syllabus"}</p>
        </div>
        <button type="button" disabled={busy} onClick={reset} className={btnSecondary}>Change target subject</button>
      </div>
      <h2 className={`mt-7 ${h2}`}>What to know first</h2>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {run.prerequisites.map((p, index) => (
          <li key={p.subject} className={panel}>
            <h3 className="font-display text-lg font-bold">{p.subject}</h3>
            <p className="my-3 text-muted">{p.reason}</p>
            <div className="flex flex-wrap items-center gap-2">
              {!(run.assessment_source === "ai" && run.assessment_index === index) && (
                <button type="button" className={btnSecondary} disabled={busy} onClick={() => { uploadToken.current++; setUploadIndex(index); }}>{run.materials[index] ? "Replace PDF" : "Add prior course PDF"}</button>
              )}
              {run.materials[index] && <button type="button" className="min-h-11 px-2 font-semibold text-primary underline" disabled={busy}
                onClick={() => void showMaterial(run.materials[index])}>View material</button>}
              {run.materials[index] && run.assessment_source !== "ai" && (!question || question.id === "foundation") && !run.evidence.length && (
                <button type="button" className={btnPrimary} disabled={busy} onClick={() => void update(() => buildMentorCheck(run.id, index))}>Build a check from this PDF</button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {error && <p className="mt-3 text-danger-fg" role="alert">{error}</p>}
      {material && (
        <section className={`mt-4 ${panel}`}>
          <h2 className={h2}>{material.title}</h2>
          <p className="mt-2 text-muted">Coverage from your PDF · {material.analysis_source} analysis</p>
          {material.analyzed_pages && (
            <p className="mt-2 text-sm text-muted">
              Automatically selected {material.analyzed_pages.length} of {material.page_count} pages.
              {" "}Original PDF pages {material.analyzed_pages.join(", ")}.
            </p>
          )}
          <ul className="mt-2 list-disc pl-5">
            {material.concepts.map((c) => <li key={c.id}>{c.label.en}{c.evidence[0] && ` · ${c.evidence[0].source_slide ? "slide " + c.evidence[0].source_slide : "page " + c.evidence[0].pdf_page}`}</li>)}
          </ul>
          <button type="button" className={`mt-3 ${btnSecondary}`} onClick={() => setMaterial(null)}>Close material</button>
        </section>
      )}
      {run.review_topic && (
        <section aria-labelledby="mentor-check" className={`mt-8 max-w-3xl ${panel}`}>
          <h2 id="mentor-check" className={h2}>Check your readiness</h2>
          <p className="mt-2 text-muted">{run.assessment_source === "ai" ? "AI-generated questions from your material" : "Reviewed questions"} · {run.review_topic}</p>
          {run.assessment_evidence && (
            <details className="mt-3 rounded-lg border border-line p-3">
              <summary className="cursor-pointer font-semibold">Source in your prior course · {run.assessment_evidence.source_slide
                ? `slide ${run.assessment_evidence.source_slide}` : `page ${run.assessment_evidence.pdf_page}`}</summary>
              <blockquote className="mt-2 text-sm text-muted">{run.assessment_evidence.excerpt}</blockquote>
            </details>
          )}
          {foundation && transfer && (
            <div className="mt-4 rounded-lg border border-line bg-idle-bg p-4" aria-live="polite">
              <p className="font-bold">{foundation.correct && !transfer.correct ? "You know the foundation. There’s a gap in applying it."
                : !foundation.correct && transfer.correct ? "Your answers were mixed. Review the foundation."
                : !foundation.correct ? "Start by revising the foundation and practising how to apply it."
                : "You demonstrated both skills in this check."}</p>
              <ul className="mt-2 list-disc pl-5 text-sm">
                {run.evidence.map((entry) => <li key={entry.question_id}>{checkpoints[entry.question_id]} · {entry.correct ? "Demonstrated" : "Needs practice"}</li>)}
              </ul>
              {run.target_connection && <p className="mt-3 text-sm">{run.target_connection}</p>}
            </div>
          )}
          {run.lesson && <p className="mt-4">{run.lesson}</p>}
          {question && (
            <form key={question.id} className="mt-5" onSubmit={(event) => {
              event.preventDefault();
              if (choice !== null && !busy && run.assessment_source) {
                const source = run.assessment_source;
                void update(() => answerMentorQuestion(run.id, question.id, choice, source));
              }
            }}>
              <h3 className="font-semibold">{checkpoints[question.id]}</h3>
              <fieldset disabled={busy} className="mt-3">
                <legend lang={question.language}>{question.prompt}</legend>
                <div className="mt-3 flex flex-col gap-2">
                  {question.choices.map((label, index) => (
                    <label key={label} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-control px-3">
                      <input type="radio" name="mentor-choice" checked={choice === index} onChange={() => setChoice(index)} />
                      <span lang={question.language}>{label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <button className={`mt-4 ${btnPrimary}`} disabled={busy || choice === null} type="submit">{busy ? "Saving…" : "Submit answer"}</button>
            </form>
          )}
        </section>
      )}
      {!run.review_topic && <p className="mt-6 text-muted">Add material under a prerequisite to build a readiness check for it.</p>}
      <MentorGraph run={run} />
    </section>
  );
}
