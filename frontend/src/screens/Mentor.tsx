import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, answerMentorQuestion, attachMentorMaterial, buildMentorCheck, createMentorRun, getCourse, getMentorFeedback, getMentorRun, selectMentorCheck } from "../api/client";
import type { CourseConcept, CourseResponse, MentorAnswerFeedback, MentorFeedback, MentorFinding, MentorQuestionId, MentorRun } from "../api/course-types";
import { ConceptGraph } from "../components/ConceptGraph";
import { Icon } from "../components/Icon";
import { PageSource } from "../components/PageSource";
import { STATE_CLASS, STATE_ICON, STATE_LABEL } from "../lib/conceptState";
import { btnPrimary, btnSecondary, field, h1, h2 } from "../lib/ui";
import { Upload } from "./Upload";
import cover from "../assets/studio-cover.jpg";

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

function AnswerResult({ answer }: { answer: MentorAnswerFeedback }) {
  return (
    <div className="mt-4 border-t border-line pt-4 first:mt-0 first:border-0 first:pt-0">
      <p className="flex items-center gap-2 font-semibold">
        <span className={`rounded-full border px-2.5 py-0.5 text-xs ${answer.correct === true
          ? STATE_CLASS.demonstrated : answer.correct === false ? "border-danger-fg bg-danger-bg text-danger-fg" : STATE_CLASS.not_assessed}`}>
          {answer.correct === null ? "Unanswered" : answer.correct ? "True" : "False"}
        </span>
        {checkpoints[answer.question_id]}
      </p>
      {answer.submitted_answer !== null && answer.correct === false && (
        <p className="mt-2 text-sm text-muted">You chose <span lang={answer.language} className="font-semibold">{answer.submitted_answer}</span></p>
      )}
      <p className="mt-2 text-sm">Correct answer <strong lang={answer.language}>{answer.correct_answer}</strong></p>
      {answer.explanation && <p lang={answer.language} className="mt-1 text-sm text-muted">{answer.explanation}</p>}
    </div>
  );
}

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
  const [feedback, setFeedback] = useState<{ run: MentorRun; data: MentorFeedback } | null>(null);
  const [feedbackError, setFeedbackError] = useState("");
  const [feedbackRetry, setFeedbackRetry] = useState(0);
  const [reviewQuestion, setReviewQuestion] = useState<MentorQuestionId | null>(null);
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

  useEffect(() => {
    if (!run?.assessment_id) return;
    const controller = new AbortController();
    setFeedbackError("");
    void getMentorFeedback(run.id, run.assessment_id, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setFeedback({ run, data }); })
      .catch((e) => { if (!controller.signal.aborted) setFeedbackError(e instanceof Error ? e.message : "Could not load answer feedback."); });
    return () => controller.abort();
  }, [run, feedbackRetry]);

  function reset() {
    sessionStorage.removeItem(KEY);
    setRun(null); setSavedId(null); setChoice(null); setError(""); setMaterial(null); setSubject(""); setSyllabus(null);
    setPascalBridge(false); setGraphOpen(false);
    setReviewQuestion(null); setFeedback(null);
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
    if (await update(action)) {
      setReviewQuestion(null);
      requestAnimationFrame(() => checkHeading.current?.focus());
    }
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
    <section className="mx-auto grid max-w-6xl overflow-hidden rounded-3xl border border-line bg-surface lg:grid-cols-[1fr_.85fr]">
      <div className="min-w-0 px-6 py-10 sm:px-12 sm:py-14 lg:px-14 lg:py-20">
        <h1 ref={goalHeading} tabIndex={-1} className="editorial-title max-w-[14ch] text-5xl leading-[1.04] sm:text-6xl">
          What course are you preparing for?
        </h1>
        <p className="mt-5 max-w-md text-lg text-muted">Find your starting point and practise the skills you’ll need for your course.</p>
        <form className="mt-9 max-w-lg" onSubmit={submitGoal}>
          <label htmlFor="target-subject" className="block font-semibold">Course or subject</label>
          <input id="target-subject" maxLength={120} minLength={2} required autoComplete="off" value={subject}
            onChange={(event) => setSubject(event.target.value)} disabled={busy} className={"mt-2 " + field} />
          {isJava && (
            <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-2">
              <input type="checkbox" checked={pascalBridge} disabled={busy} onChange={(event) => setPascalBridge(event.target.checked)} />
              Use the French Pascal to German Java bridge
            </label>
          )}
          <button type="submit" disabled={busy || subject.trim().length < 2} className={"mt-4 w-full sm:w-auto " + btnPrimary}>
            {busy ? "Building your plan…" : "Build my plan"} <span aria-hidden="true">↗</span>
          </button>
          {busy && <p className="mt-3 text-sm text-muted" role="status">Identifying the skills you’ll use in this course.</p>}
          {error && <p className="mt-3 text-danger-fg" role="alert">{error}</p>}
          <div className="mt-7 border-t border-line pt-3">
            {syllabus && <p className="mt-2 font-semibold break-words">{syllabus.title}</p>}
            <button type="button" disabled={busy}
              onClick={() => { uploadToken.current++; setUploadingSyllabus(true); }}
              className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary underline underline-offset-4">
              <Icon name="file" size={17} />{syllabus ? "Replace syllabus" : "Add a syllabus (optional)"}
            </button>
            {syllabus && <button type="button" disabled={busy} className="ml-3 min-h-11 text-sm text-primary underline"
              onClick={() => setSyllabus(null)}>Remove syllabus</button>}
          </div>
        </form>
      </div>
      <picture className="relative hidden min-h-full overflow-hidden bg-band lg:block">
        <source media="(min-width: 64rem)" srcSet={cover} />
        <img alt="" className="absolute h-full w-full object-cover object-[50%_60%]" />
      </picture>
    </section>
  );

  if (uploadIndex !== null) return (
    <section>
      <button type="button" disabled={busy} className="mb-6 min-h-11 font-semibold text-primary underline underline-offset-4"
        onClick={() => { uploadToken.current++; setUploadIndex(null); }}>Back to study plan</button>
      <Upload focus={{ target: run.subject, prerequisite: run.prerequisites[uploadIndex].subject,
        reason: run.prerequisites[uploadIndex].reason, searchTerms: run.prerequisites[uploadIndex].search_terms }} onCourse={async (course) => {
        if (uploadToken.current !== uploadIndexToken) return;
        if (await update(() => attachMentorMaterial(run.id, uploadIndex, course.course_id))) setMaterial(course);
        setUploadIndex(null);
      }} />
    </section>
  );

  const activeProgress = run.assessment_index === null ? null : run.progress[run.assessment_index];
  const activeSubject = run.assessment_index === null ? null : run.prerequisites[run.assessment_index].subject;
  const nextIndex = run.prerequisites.findIndex((_, i) => i !== run.assessment_index && !run.progress[i].complete);
  const completed = Object.values(run.progress).filter((progress) => progress.complete).length;
  const feedbackData = feedback?.run === run ? feedback.data : null;
  const reviewed = feedbackData?.answers.find((answer) => answer.question_id === reviewQuestion);
  const citation = feedbackData?.source ?? run.assessment_evidence;
  const sourceCourse = feedbackData?.course_id ?? activeProgress?.material_course_id;
  const startCheck = (index: number) => void openCheck(() => buildMentorCheck(run.id, index));
  const selectCheck = (index: number) => run.progress[index].has_check
    ? void openCheck(() => selectMentorCheck(run.id, index)) : startCheck(index);

  async function submitAnswer(answer: number | null) {
    if (!run || !question || !run.assessment_source || !run.assessment_id || busy) return;
    const { assessment_source, assessment_id } = run;
    if (await update(() => answerMentorQuestion(run.id, question.id, answer, assessment_source, assessment_id))) {
      setReviewQuestion(question.id);
      requestAnimationFrame(() => checkHeading.current?.focus());
    }
  }

  const checkTitle = reviewQuestion ? "Answer review" : activeProgress?.complete ? "Check results"
    : question?.id === "practice" ? "Practice" : question?.id === "reassessment" ? "Reassessment" : "Readiness check";

  return (
    <section>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-line pb-5 sm:mb-8">
        <div className="min-w-0">
          <p className="mb-2 text-sm font-semibold text-muted">Preparing for</p>
          <h1 ref={goalHeading} tabIndex={-1} className="editorial-title break-words text-4xl sm:text-6xl">{run.subject}</h1>
          {run.syllabus_title && <p className="mt-2 break-words text-sm text-muted">{run.syllabus_title}</p>}
        </div>
        <button type="button" disabled={busy} onClick={reset}
          className="min-h-11 text-sm font-semibold text-primary underline underline-offset-4">Change course</button>
      </header>

      <div className="overflow-hidden rounded-3xl border border-line bg-surface lg:grid lg:grid-cols-[18rem_minmax(0,1fr)]">
        <div className="min-w-0 px-5 py-7 sm:px-9 sm:py-9 lg:col-start-2 lg:row-start-1">
          {busy && !question && <p className="mb-4 text-muted" role="status">Updating your study plan…</p>}
          {error && <p className="mb-4 rounded-lg bg-danger-bg p-3 text-danger-fg" role="alert">{error}</p>}
          {material && (
            <section className="mb-6 rounded-2xl border border-line bg-bg p-4">
              <h2 className={h2}>{material.title}</h2>
              <p className="mt-2 text-sm text-muted">PDF analysis · {material.analysis_source}</p>
              {material.analyzed_pages && <p className="mt-2 text-sm">Selected pages {material.analyzed_pages.join(", ")} of {material.page_count}</p>}
              <ul className="mt-2 list-disc pl-5 text-sm">
                {material.concepts.map((concept) => <li key={concept.id}>{concept.label.en}</li>)}
              </ul>
              <button type="button" className="mt-3 min-h-11 font-semibold text-primary underline" onClick={() => setMaterial(null)}>Close material</button>
            </section>
          )}

          {run.review_topic && (
            <section aria-labelledby="mentor-check">
              <p className="mb-2 font-semibold text-primary">{activeSubject}</p>
              <h2 id="mentor-check" ref={checkHeading} tabIndex={-1} className="editorial-title text-4xl">{checkTitle}</h2>
              <p className="mt-2 break-words text-muted">{run.review_topic}</p>

              {reviewQuestion && (
                <div className="mt-5 max-w-2xl rounded-2xl border border-line bg-bg p-4 sm:p-6">
                  {reviewed ? <AnswerResult answer={reviewed} /> : feedbackError ? (
                    <div>
                      <p role="alert" className="text-danger-fg">{feedbackError}</p>
                      <button type="button" className="mt-2 min-h-11 font-semibold text-primary underline" onClick={() => setFeedbackRetry((value) => value + 1)}>Reload feedback</button>
                    </div>
                  ) : <p role="status" className="text-muted">Loading answer feedback…</p>}
                  {citation && <PageSource title="Supporting passage" courseId={sourceCourse} evidence={citation} />}
                  <button type="button" disabled={!reviewed && !feedbackError} className={"mt-5 " + btnPrimary} onClick={() => {
                    setReviewQuestion(null);
                    requestAnimationFrame(() => checkHeading.current?.focus());
                  }}>{question ? "Continue" : "See check results"}</button>
                </div>
              )}

              {!reviewQuestion && run.evidence.length > 0 && (
                <div className="mt-5 max-w-2xl border-l-2 border-primary bg-primary-soft px-4 py-3">
                  {activeProgress?.complete && <p className="font-semibold">{activeProgress.state === "demonstrated"
                    ? "You demonstrated the skills sampled in this check." : "This skill still needs practice."}</p>}
                  {run.findings.length > 0 && <p className="text-sm">Initial finding · {run.findings.map((finding) => findingLabels[finding]).join(" · ")}</p>}
                  {activeProgress && <p className="mt-1 text-sm">{activeProgress.next_action}</p>}
                </div>
              )}

              {!reviewQuestion && run.lesson && question?.id === "practice" && (
                <details open className="mt-4 max-w-2xl rounded-xl border border-line px-4 py-3">
                  <summary className="cursor-pointer font-semibold">What to review</summary>
                  <p className="mt-2 whitespace-pre-wrap break-words text-muted">{run.lesson}</p>
                </details>
              )}

              {!reviewQuestion && question && (
                <form key={question.id} className="mt-6 max-w-2xl" onSubmit={(event) => {
                  event.preventDefault();
                  if (choice !== null) void submitAnswer(choice);
                }}>
                  <fieldset disabled={busy} className="min-w-0">
                    <legend lang={question.language} className="max-w-full whitespace-pre-wrap break-words text-xl font-semibold">{question.prompt}</legend>
                    <div className="mt-4 grid gap-2">
                      {question.choices.map((label, index) => (
                        <label key={label} className={"flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-4 py-2 hover:border-primary " +
                          (choice === index ? "border-primary bg-primary-soft" : "border-line")}>
                          <input type="radio" name="mentor-choice" checked={choice === index} onChange={() => setChoice(index)} />
                          <span lang={question.language} className="min-w-0 whitespace-pre-wrap break-words">{label}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div className="mt-5 flex flex-wrap items-center gap-4">
                    <button className={btnPrimary} disabled={busy || choice === null} type="submit">{busy ? "Checking answer…" : "Check answer"}</button>
                    <button className="min-h-11 font-semibold text-primary underline underline-offset-4 disabled:opacity-50"
                      disabled={busy} type="button" onClick={() => void submitAnswer(null)}>I don’t know yet</button>
                  </div>
                </form>
              )}

              {!reviewQuestion && activeProgress?.complete && nextIndex >= 0 && (
                <button type="button" disabled={busy} onClick={() => selectCheck(nextIndex)} className={"mt-5 " + btnPrimary}>
                  Continue to {run.prerequisites[nextIndex].subject}
                </button>
              )}

              {!reviewQuestion && feedbackData && feedbackData.answers.length > 0 && (
                <details className="mt-6 max-w-2xl border-t border-line pt-3" open={activeProgress?.complete}>
                  <summary className="cursor-pointer font-semibold">Previous answers</summary>
                  {feedbackData.answers.map((answer) => <AnswerResult key={answer.question_id} answer={answer} />)}
                  {run.target_connection && <p className="mt-3 text-sm text-muted">{run.target_connection}</p>}
                  {citation && <PageSource title="Supporting passage" courseId={sourceCourse} evidence={citation} />}
                </details>
              )}
              {!reviewQuestion && run.assessment_id && feedbackError && (
                <button type="button" className="mt-4 min-h-11 font-semibold text-primary underline"
                  onClick={() => setFeedbackRetry((value) => value + 1)}>Reload answer history</button>
              )}
            </section>
          )}

          <details open={!run.review_topic} className={run.review_topic ? "mt-8 border-t border-line pt-4" : ""}>
            <summary className="cursor-pointer font-semibold">{run.review_topic ? "Prerequisites and materials" : "Choose a prerequisite to check"}</summary>
            <ul className="mt-2 divide-y divide-line">
              {run.prerequisites.map((prerequisite, index) => {
                const progress = run.progress[index];
                return (
                  <li key={prerequisite.subject} className="min-w-0 py-5">
                    <h3 className="break-words text-lg font-semibold">{prerequisite.subject}</h3>
                    <p className="mt-1 max-w-prose text-muted">{prerequisite.reason}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                      {(!progress.has_check || (run.materials[index] && progress.can_generate)) && (
                        <button type="button" className={btnPrimary} disabled={busy} onClick={() => startCheck(index)}>
                          {run.materials[index] ? "Start check from PDF" : "Start check without a PDF"}
                        </button>
                      )}
                      {progress.has_check && run.assessment_index !== index && (
                        <button type="button" className={btnSecondary} disabled={busy} onClick={() => selectCheck(index)}>
                          {progress.complete ? "Review results" : "Continue check"}
                        </button>
                      )}
                      {progress.can_generate && (
                        <button type="button" className="min-h-11 font-semibold text-primary underline" disabled={busy}
                          onClick={() => openPriorUpload(index)}>{run.materials[index] ? "Replace PDF" : "Add prior PDF (optional)"}</button>
                      )}
                      {run.materials[index] && <button type="button" className="min-h-11 font-semibold text-primary underline" disabled={busy}
                        onClick={() => void showMaterial(run.materials[index])}>View material</button>}
                    </div>
                    {run.syllabus_evidence[index] && <PageSource title="Target syllabus" courseId={run.syllabus_course_id}
                      evidence={run.syllabus_evidence[index]} />}
                  </li>
                );
              })}
            </ul>
          </details>
        </div>

        <aside aria-label="Study plan" className="min-w-0 border-t border-line bg-bg p-5 sm:p-7 lg:col-start-1 lg:row-start-1 lg:border-r lg:border-t-0">
          <h2 className="editorial-title text-3xl">Study plan</h2>
          <p className="mt-1 text-sm text-muted">{completed} of {run.prerequisites.length} checks complete</p>
          <ol className="mt-5 divide-y divide-line">
            {run.prerequisites.map(({ subject: name }, index) => {
              const progress = run.progress[index];
              const current = index === run.assessment_index;
              return (
                <li key={name} aria-current={current ? "true" : undefined} className="py-3">
                  <p className={"break-words font-semibold " + (current ? "text-primary" : "")}>{name}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-muted">
                    <Icon name={STATE_ICON[progress.state]} size={15} />{STATE_LABEL[progress.state]}
                    {current && <span className="font-semibold">· Current</span>}
                  </p>
                </li>
              );
            })}
          </ol>
          <details className="mt-3 border-t border-line pt-4" open={graphOpen} onToggle={(event) => setGraphOpen(event.currentTarget.open)}>
            <summary className="cursor-pointer font-semibold text-primary">View dependency graph</summary>
            {graphOpen && <MentorGraph run={run} />}
          </details>
        </aside>
      </div>
    </section>
  );
}
