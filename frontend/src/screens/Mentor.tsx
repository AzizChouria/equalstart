import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, answerMentorQuestion, attachMentorMaterial, buildMentorCheck, createMentorRun, getCourse, getMentorRun, selectMentorCheck } from "../api/client";
import type { CourseConcept, CourseResponse, MentorFinding, MentorQuestionId, MentorRun } from "../api/course-types";
import { ConceptGraph } from "../components/ConceptGraph";
import { Icon } from "../components/Icon";
import { PageSource } from "../components/PageSource";
import { STATE_CLASS, STATE_ICON, STATE_LABEL } from "../lib/conceptState";
import { btnPrimary, btnSecondary, field, h1, h2, lead, panel } from "../lib/ui";
import { Upload } from "./Upload";

const KEY = "equalstart.mentor.run";

const checkpoints: Record<MentorQuestionId, string> = {
  foundation: "Check the foundation",
  notation: "Java notation with French wording",
  terminology: "German course vocabulary",
  transfer: "Apply it in the target course",
  practice: "Practise the skill",
  reassessment: "Try a fresh question",
};
const findingLabels: Record<MentorFinding, string> = {
  concept: "Review the foundation",
  notation: "Practise Java notation",
  terminology: "Review the German vocabulary",
  application: "Practise applying the skill",
  inconclusive: "Mixed answers · check the foundation again",
};

function graphNode(id: string, label: string, role: CourseConcept["role"]): CourseConcept {
  return { id, label: { en: label, de: "" }, description: "", role, origin: "inferred", evidence: [] };
}

function MentorGraph({ run }: { run: MentorRun }) {
  const completed = Object.values(run.progress).filter((entry) => entry.complete).length;
  const milestones: Record<string, string> = { target: `${completed} of ${run.prerequisites.length} checks complete` };
  const states = Object.fromEntries(Object.entries(run.progress).map(([i, p]) => [`prerequisite-${i}`, p.state]));
  const concepts = run.prerequisites.map((p, index) => {
    const id = `prerequisite-${index}`;
    const progress = run.progress[index];
    milestones[id] = progress.complete ? "Check complete"
      : progress.has_check ? "Check in progress" : "No answers yet";
    return graphNode(id, p.subject, "prerequisite");
  });
  return (
    <section aria-label="Dependency graph" className="mt-3">
      <p className="mb-3 text-sm text-muted">Arrows point from prerequisites to the target course.</p>
      <ConceptGraph concepts={[...concepts, graphNode("target", run.subject, "taught")]}
        edges={concepts.map(({ id }) => ({ source: id, target: "target" }))}
        states={states} milestones={milestones} />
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
  const [uploadingSyllabus, setUploadingSyllabus] = useState(false);
  const [syllabus, setSyllabus] = useState<CourseResponse | null>(null);
  const [pascalBridge, setPascalBridge] = useState(false);
  const [material, setMaterial] = useState<CourseResponse | null>(null);
  const [graphOpen, setGraphOpen] = useState(false);
  const uploadToken = useRef(0);
  const uploadIndexToken = uploadToken.current;
  const question = run?.question;
  const isJava = subject.trim().toLowerCase() === "java";
  const goalHeading = useRef<HTMLHeadingElement>(null);
  const checkHeading = useRef<HTMLHeadingElement>(null);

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
    setRun(null); setSavedId(null); setChoice(null); setError(""); setMaterial(null); setSubject(""); setSyllabus(null);
    setPascalBridge(false); setGraphOpen(false);
    requestAnimationFrame(() => goalHeading.current?.focus());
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

  async function submitGoal(event: FormEvent) {
    event.preventDefault();
    if (subject.trim().length >= 2 && !busy) {
      if (await update(() => createMentorRun(subject, syllabus?.course_id, isJava && pascalBridge ? "fr_pascal" : undefined))) {
        requestAnimationFrame(() => goalHeading.current?.focus());
      }
    }
  }

  function openPriorUpload(index: number) {
    uploadToken.current++;
    setUploadIndex(index);
  }

  async function openCheck(action: () => Promise<MentorRun>) {
    if (await update(action)) requestAnimationFrame(() => checkHeading.current?.focus());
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

  if (!run && uploadingSyllabus) return (
    <section>
      <button type="button" className={`mb-5 ${btnSecondary}`} onClick={() => { uploadToken.current++; setUploadingSyllabus(false); }}>Back to target subject</button>
      <Upload syllabus onCourse={(course) => {
        if (uploadToken.current !== uploadIndexToken) return;
        setSyllabus(course);
        setUploadingSyllabus(false);
      }} />
    </section>
  );

  if (!run) return (
    <section className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.13fr)_minmax(0,.87fr)] lg:gap-12 lg:py-8">
      <div>
        <h1 ref={goalHeading} tabIndex={-1} className={`${h1} max-w-[16ch] lg:text-6xl`}>What course are you preparing for?</h1>
        <p className={lead}>Find the skills you’ll need, check what you already know, and practise what will help you follow the course.</p>
        <form className={`mt-7 ${panel}`} onSubmit={submitGoal}>
          <label htmlFor="target-subject" className="font-semibold">Course or subject</label>
          <input id="target-subject" maxLength={120} minLength={2} required autoComplete="off" value={subject}
            onChange={(e) => setSubject(e.target.value)} disabled={busy} className={`mt-2 ${field}`} placeholder="e.g. Machine learning" />
          <div className="mb-5 mt-3 flex flex-wrap gap-2" role="group" aria-label="Example subjects">
            {["Machine learning", "Java"].map((example) => (
              <button key={example} type="button" className="min-h-11 rounded-full border border-line bg-bg px-4 text-sm font-semibold hover:border-primary disabled:opacity-50" disabled={busy} onClick={() => setSubject(example)}>{example}</button>
            ))}
          </div>
          {isJava && (
            <label className="mb-4 flex min-h-11 cursor-pointer items-center gap-2">
              <input type="checkbox" checked={pascalBridge} disabled={busy} onChange={(event) => setPascalBridge(event.target.checked)} />
              Use the French Pascal to German Java bridge
            </label>
          )}
          <button type="submit" disabled={busy || subject.trim().length < 2} className={btnPrimary}>{busy ? "Finding prerequisites…" : "Find my prerequisites"}</button>
          <div className="mt-5 border-t border-line pt-3">
            {syllabus && <p className="mb-2 text-muted">Target syllabus · {syllabus.title}</p>}
            <button type="button" className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline underline-offset-4 disabled:opacity-50" disabled={busy}
              onClick={() => { uploadToken.current++; setUploadingSyllabus(true); }}><Icon name="file" size={16} />{syllabus ? "Replace target syllabus" : "Add target syllabus (optional)"}</button>
            {syllabus && <button type="button" className="ml-3 min-h-11 text-primary underline" disabled={busy} onClick={() => setSyllabus(null)}>Remove syllabus</button>}
          </div>
          {busy && <p className="mt-3 text-sm text-muted" role="status">Finding the foundations you’ll use in this course.</p>}
          {error && <p className="mt-3 text-danger-fg" role="alert">{error}</p>}
        </form>
        <a href="#/onboarding" className="mt-5 inline-block text-sm font-semibold text-primary underline underline-offset-4">Try the original Java demo with fixed questions</a>
      </div>
      <aside aria-labelledby="studio-example" className="rounded-3xl border border-band-line bg-band p-6 text-band-fg sm:p-8 lg:mt-3">
        <p className="text-sm font-semibold text-band-muted">Example readiness plan</p>
        <h2 id="studio-example" className="mt-2 font-display text-3xl font-bold tracking-tight">Machine Learning</h2>
        <p className="mt-2 max-w-prose text-band-muted">See how a prerequisite shows up in the course you want to take.</p>
        <ol className="mt-7 grid gap-3">
          {[
            ["Check the foundation", "Calculate a dot product."],
            ["Apply it in the course", "Use the dot product to compute a model’s prediction score."],
            ["Practise and try again", "Review the worked example, then try a fresh question."],
          ].map(([title, description], i) => (
            <li key={title} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-xl border border-band-line p-3 sm:p-4">
              <span aria-hidden="true" className="grid size-7 place-items-center rounded-md bg-primary-soft text-sm font-bold text-primary">{i + 1}</span>
              <div><p className="font-bold">{title}</p><p className="mt-1 text-sm text-band-muted">{description}</p></div>
            </li>
          ))}
        </ol>
      </aside>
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

  const activeProgress = run.assessment_index === null ? undefined : run.progress[run.assessment_index];
  const nextIndex = run.prerequisites.findIndex((_, index) => index !== run.assessment_index && !run.progress[index].complete);
  const startCheck = (index: number) => void openCheck(() => buildMentorCheck(run.id, index));
  const selectNext = (index: number) => run.progress[index].has_check
    ? void openCheck(() => selectMentorCheck(run.id, index)) : startCheck(index);
  const submitAnswer = (answer: number | null) => {
    if (question && run.assessment_source && run.assessment_id && !busy) {
      const { assessment_source, assessment_id } = run;
      void openCheck(() => answerMentorQuestion(run.id, question.id, answer, assessment_source, assessment_id));
    }
  };
  const stage = activeProgress?.complete ? 3 : run.evidence.length ? 2 : 1;
  const completed = Object.values(run.progress).filter((progress) => progress.complete).length;
  const activeSubject = run.assessment_index === null ? null : run.prerequisites[run.assessment_index].subject;
  const prerequisiteList = (
    <ul className="mt-4 grid gap-3">
      {run.prerequisites.map((p, index) => {
        const progress = run.progress[index];
        return <li key={p.subject} className="min-w-0 rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="font-display text-xl font-bold break-words">{p.subject}</h3>
            <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${STATE_CLASS[progress.state]}`}>
              <Icon name={STATE_ICON[progress.state]} size={13} />{STATE_LABEL[progress.state]}
            </span>
          </div>
          <p className="my-3 text-muted">{p.reason}</p>
          {progress.has_check && <p className="mb-3 text-sm">{progress.next_action}</p>}
          <div className="flex flex-wrap items-center gap-2">
            {(!progress.has_check || (run.materials[index] && progress.can_generate)) && (
              <button type="button" className={btnPrimary} disabled={busy} onClick={() => startCheck(index)}>
                {run.materials[index] ? "Start check from PDF" : "Start check without a PDF"}
              </button>
            )}
            {progress.can_generate && (
              <button type="button" className={btnSecondary} disabled={busy} onClick={() => openPriorUpload(index)}>{run.materials[index] ? "Replace PDF" : "Add prior course PDF (optional)"}</button>
            )}
            {run.materials[index] && <button type="button" className="min-h-11 px-2 font-semibold text-primary underline" disabled={busy}
              onClick={() => void showMaterial(run.materials[index])}>View material</button>}
            {progress.has_check && run.assessment_index !== index && (
              <button type="button" className={btnSecondary} disabled={busy}
                onClick={() => void openCheck(() => selectMentorCheck(run.id, index))}>
                {progress.complete ? "Review results" : "Continue check"}
              </button>
            )}
          </div>
          {run.syllabus_evidence[index] && <PageSource title="Why this matters in your target syllabus"
            courseId={run.syllabus_course_id} evidence={run.syllabus_evidence[index]} />}
          {progress.source_evidence && <PageSource title="Review this section"
            courseId={progress.material_course_id} evidence={progress.source_evidence} />}
        </li>;
      })}
    </ul>
  );
  return (
    <section>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="mb-2 text-sm font-semibold text-muted">Preparing for</p>
          <h1 ref={goalHeading} tabIndex={-1} className={`${h1} break-words`}>{run.subject}</h1>
          {run.syllabus_title && <p className="mt-2 flex items-center gap-2 text-muted"><Icon name="file" size={16} />{run.syllabus_title}</p>}
        </div>
        <button type="button" disabled={busy} onClick={reset} className={btnSecondary}>Change target subject</button>
      </div>
      <ol className="mt-6 grid grid-cols-2 overflow-hidden rounded-xl border border-line bg-surface sm:grid-cols-4" aria-label="Readiness journey">
        {["Goal", "Check", "Practice", "Progress"].map((label, i) => (
          <li key={label} aria-current={stage === i ? "step" : undefined}
            className={`flex items-center gap-2 border-b border-r border-line px-3 py-3 text-sm font-semibold sm:border-b-0 ${stage === i ? "bg-primary-soft text-primary" : "text-muted"}`}>
            {i === 0 ? <Icon name="check" size={16} /> : <span aria-hidden="true" className="font-mono text-xs">{i + 1}</span>}
            {label}
          </li>
        ))}
      </ol>
      <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-4">
          {busy && !question && <p className="rounded-xl border border-line bg-surface p-3 text-muted" role="status">Updating your readiness plan…</p>}
          {error && <p className="rounded-xl border border-danger-fg bg-danger-bg p-3 text-danger-fg" role="alert">{error}</p>}
          {material && (
            <section className={panel}>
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
            <section aria-labelledby="mentor-check" className={panel}>
              <p className="mb-2 text-sm font-semibold text-primary">{activeSubject}</p>
              <h2 id="mentor-check" ref={checkHeading} tabIndex={-1} className="font-display text-3xl font-bold tracking-tight">
                {activeProgress?.complete ? "Check results" : question?.id === "practice" ? "Practice" : question?.id === "reassessment" ? "Reassessment" : "Readiness check"}
              </h2>
              <p className="mt-2 text-muted break-words">
                {run.assessment_source === "reviewed" ? "Previously saved demo questions"
                  : activeProgress?.material_course_id ? "AI-generated questions from your material"
                  : "AI-generated questions for your target course"} · {run.review_topic}
              </p>
              {run.evidence.length > 0 && (
                <div className="mt-5 rounded-xl border border-line bg-primary-soft p-4" aria-live="polite">
                  {activeProgress?.complete && (
                    <p className="font-bold">{activeProgress.state === "demonstrated"
                      ? "You demonstrated the skills sampled in this check."
                      : "This skill still needs practice."}</p>
                  )}
                  {run.findings.length > 0 && (
                    <p className={activeProgress?.complete ? "mt-2 text-sm" : "font-bold"}>
                      Initial finding · {run.findings.map((finding) => findingLabels[finding]).join(" · ")}
                    </p>
                  )}
                  {activeProgress && <p className="mt-2 text-sm">Next step · {activeProgress.next_action}</p>}
                </div>
              )}
              {run.lesson && (
                <details className="mt-4 rounded-xl border border-line bg-bg p-4" key={run.assessment_id} open={question?.id === "practice"}>
                  <summary className="cursor-pointer font-semibold">What to review</summary>
                  <p className="mt-2 whitespace-pre-wrap break-words">{run.lesson}</p>
                </details>
              )}
              {question && (
                <form key={question.id} className="mt-5" onSubmit={(event) => {
                  event.preventDefault();
                  if (choice !== null) submitAnswer(choice);
                }}>
                  <h3 className="font-semibold text-primary">{checkpoints[question.id]}</h3>
                  <fieldset disabled={busy} className="mt-3 min-w-0">
                    <legend lang={question.language} className="max-w-full text-lg font-semibold whitespace-pre-wrap break-words">{question.prompt}</legend>
                    <div className="mt-3 flex flex-col gap-2">
                      {question.choices.map((label, index) => (
                        <label key={label} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 hover:border-primary ${choice === index ? "border-primary bg-primary-soft" : "border-control"}`}>
                          <input type="radio" name="mentor-choice" checked={choice === index} onChange={() => setChoice(index)} />
                          <span lang={question.language} className="min-w-0 break-words">{label}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button className={btnPrimary} disabled={busy || choice === null} type="submit">{busy ? "Saving…" : "Submit answer"}</button>
                    <button className={btnSecondary} disabled={busy} type="button" onClick={() => submitAnswer(null)}>I don’t know yet</button>
                  </div>
                </form>
              )}
              {activeProgress?.complete && nextIndex >= 0 && (
                <button type="button" disabled={busy} onClick={() => selectNext(nextIndex)} className={`mt-5 ${btnPrimary}`}>
                  Continue to {run.prerequisites[nextIndex].subject}
                </button>
              )}
            </section>
          )}
          {run.review_topic ? (
            <details className="rounded-2xl border border-line bg-surface p-4">
              <summary className="cursor-pointer font-bold">Choose another prerequisite or add materials</summary>
              {prerequisiteList}
            </details>
          ) : (
            <section aria-labelledby="prerequisite-heading">
              <h2 id="prerequisite-heading" className={h2}>What to know first</h2>
              <p className="mt-1 text-muted">{run.source === "reviewed" ? "Reviewed demo plan." : "AI-suggested prerequisites."} You can start any check without a PDF.</p>
              {prerequisiteList}
            </section>
          )}
        </div>
        <aside aria-label="Readiness map and evidence" className="grid min-w-0 gap-4">
          <section className={panel} aria-labelledby="readiness-map-title">
            <h2 id="readiness-map-title" className={h2}>Your readiness map</h2>
            <p className="mt-1 text-sm text-muted">{completed} of {run.prerequisites.length} checks complete</p>
            <ol className="mt-4 grid gap-2">
              {run.prerequisites.map(({ subject: name }, index) => {
                const progress = run.progress[index];
                return (
                  <li key={name} className={`min-w-0 rounded-xl border p-3 ${index === run.assessment_index ? "border-primary bg-primary-soft" : "border-line"}`}>
                    <p className="font-semibold break-words">{name}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-muted">
                      <Icon name={STATE_ICON[progress.state]} size={15} />{STATE_LABEL[progress.state]}
                      {index === run.assessment_index && <span className="font-semibold text-primary">· Current check</span>}
                    </p>
                  </li>
                );
              })}
            </ol>
            <details className="mt-4 border-t border-line pt-3" open={graphOpen} onToggle={(event) => setGraphOpen(event.currentTarget.open)}>
              <summary className="cursor-pointer font-semibold text-primary">View dependency graph</summary>
              {graphOpen && <MentorGraph run={run} />}
            </details>
          </section>
          {run.evidence.length > 0 && (
            <section className={panel} aria-labelledby="evidence-title">
              <h2 id="evidence-title" className={h2}>Evidence from this check</h2>
              <ul className="mt-3 grid gap-2 text-sm">
                {run.evidence.map((entry) => (
                  <li key={entry.question_id} className="grid grid-cols-[auto_1fr] items-start gap-2 border-b border-line pb-2 last:border-0">
                    <Icon name={entry.correct ? "check" : "circle"} size={16} className="mt-0.5" />
                    <div><p className="font-semibold">{checkpoints[entry.question_id]}</p>
                      <p className="text-muted">{entry.correct ? "Demonstrated" : "Needs practice"}</p></div>
                  </li>
                ))}
              </ul>
              {run.target_connection && <p className="mt-3 border-t border-line pt-3 text-sm"><strong>Why it matters.</strong> {run.target_connection}</p>}
              {run.assessment_evidence && <PageSource title="Source in your prior course"
                courseId={activeProgress?.material_course_id} evidence={run.assessment_evidence} />}
            </section>
          )}
        </aside>
      </div>
    </section>
  );
}
