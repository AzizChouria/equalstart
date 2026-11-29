import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, answerMentorQuestion, attachMentorMaterial, buildMentorCheck, createMentorRun, getCourse, getMentorFeedback, getMentorRun, selectMentorCheck } from "../api/client";
import type { CourseResponse, MentorAnswerFeedback, MentorFeedback, MentorFinding, MentorQuestionId, MentorRun } from "../api/course-types";
import { Icon } from "../components/Icon";
import { PageSource } from "../components/PageSource";
import { SkillMap } from "../components/SkillMap";
import { STATE_CLASS } from "../lib/conceptState";
import { btnPrimary, btnSecondary, field, h1, h2 } from "../lib/ui";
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

function AnswerResult({ answer, animate = false }: { answer: MentorAnswerFeedback; animate?: boolean }) {
  return (
    <div className="mt-4 border-t border-line pt-4 first:mt-0 first:border-0 first:pt-0">
      <p className="flex items-center gap-2 font-semibold">
        <span data-correct={answer.correct === true} className={`${animate ? "journey-result" : ""} rounded-full border px-2.5 py-0.5 text-xs ${answer.correct === true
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

export function Mentor({ onReview, onFixtureGoal }: {
  onReview: (runId: string) => Promise<void>;
  onFixtureGoal?: (subject: string) => Promise<void>;
}) {
  const [subject, setSubject] = useState("");
  const [run, setRun] = useState<MentorRun | null>(null);
  const [savedId, setSavedId] = useState(() => sessionStorage.getItem(KEY));
  const [busy, setBusy] = useState(false);
  const [preparingCheck, setPreparingCheck] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [uploadIndex, setUploadIndex] = useState<number | null>(null);
  const [uploadingSyllabus, setUploadingSyllabus] = useState(false);
  const [syllabus, setSyllabus] = useState<CourseResponse | null>(null);
  const [pascalBridge, setPascalBridge] = useState(false);
  const [material, setMaterial] = useState<CourseResponse | null>(null);
  const [feedback, setFeedback] = useState<{ run: MentorRun; data: MentorFeedback } | null>(null);
  const [feedbackError, setFeedbackError] = useState("");
  const [feedbackRetry, setFeedbackRetry] = useState(0);
  const [reviewQuestion, setReviewQuestion] = useState<MentorQuestionId | null>(null);
  const [selectedSkill, setSelectedSkill] = useState<number | null>(null);
  const uploadToken = useRef(0);
  const uploadIndexToken = uploadToken.current;
  const question = run?.question;
  const isJava = subject.trim().toLowerCase() === "java";
  const goalHeading = useRef<HTMLHeadingElement>(null);
  const checkHeading = useRef<HTMLHeadingElement>(null);
  const waypointHeading = useRef<HTMLHeadingElement>(null);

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
    setPascalBridge(false);
    setReviewQuestion(null); setFeedback(null);
    setSelectedSkill(null);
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
      if (onFixtureGoal) await openReview(() => onFixtureGoal(subject));
      else if (await update(() => createMentorRun(subject, syllabus?.course_id, isJava && pascalBridge ? "fr_pascal" : undefined))) {
        requestAnimationFrame(() => goalHeading.current?.focus());
      }
    }
  }

  async function openReview(open: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await open(); }
    catch (e) { setError(e instanceof Error ? e.message : "Ana could not open your study plan."); }
    finally { setBusy(false); }
  }

  function openPriorUpload(index: number) {
    uploadToken.current++;
    setUploadIndex(index);
  }

  async function openCheck(action: () => Promise<MentorRun>) {
    if (await update(action)) {
      setReviewQuestion(null);
      setSelectedSkill(null);
      requestAnimationFrame(() => checkHeading.current?.focus());
    }
  }

  if (savedId && !run) return (
    <div className="arena-sheet p-5 sm:p-8">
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
    <section className="arena-sheet p-5 sm:p-8">
      <button type="button" className={`mb-5 ${btnSecondary}`} onClick={() => { uploadToken.current++; setUploadingSyllabus(false); }}>Back to target subject</button>
      <Upload syllabus onCourse={(course) => {
        if (uploadToken.current !== uploadIndexToken) return;
        setSyllabus(course);
        setUploadingSyllabus(false);
      }} />
    </section>
  );

  if (!run) return (
    <section className="arena-hero">
      <h1 ref={goalHeading} tabIndex={-1} className="arena-title">
        What course are you preparing for?
      </h1>
      <p className="arena-muted mx-auto mt-4 max-w-lg text-base sm:text-lg">Play a short round for each skill and see what to practise before class.</p>
      <form className="arena-sheet p-5 sm:p-8" onSubmit={submitGoal}>
        <label htmlFor="target-subject" className="block font-semibold">Course or subject</label>
        <input id="target-subject" maxLength={120} minLength={2} required autoComplete="off" value={subject}
          onChange={(event) => setSubject(event.target.value)} disabled={busy} className={"mt-2 " + field} />
        {isJava && (
          <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-2">
            <input type="checkbox" checked={pascalBridge} disabled={busy} onChange={(event) => setPascalBridge(event.target.checked)} />
            Use the French Pascal to German Java bridge
          </label>
        )}
        <button type="submit" disabled={busy || subject.trim().length < 2} className={"arena-action mt-4 w-full " + btnPrimary}>
          {busy ? "Building your skill map…" : "Build my plan"} <span aria-hidden="true">↗</span>
        </button>
        {busy && (
          <div className="mt-3" role="status">
            <p className="text-sm text-muted">Finding the skills you’ll use in this course.</p>
            <div aria-hidden="true" className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-primary-soft">
              <div className="indeterminate-bar h-full w-1/4 rounded-full bg-primary" />
            </div>
          </div>
        )}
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
    </section>
  );

  if (uploadIndex !== null) return (
    <section className="arena-sheet p-5 sm:p-8">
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
  const selectedIndex = selectedSkill ?? run.assessment_index ?? 0;
  const progress = Object.values(run.progress);
  const canReview = progress.every((p) => p.complete) && progress.some((p) => p.state === "needs_practice");
  const showCheck = Boolean(run.review_topic && selectedIndex === run.assessment_index);
  const feedbackData = feedback?.run === run ? feedback.data : null;
  const reviewed = feedbackData?.answers.find((answer) => answer.question_id === reviewQuestion);
  const citation = feedbackData?.source ?? run.assessment_evidence;
  const sourceCourse = feedbackData?.course_id ?? activeProgress?.material_course_id;
  const startCheck = async (index: number) => {
    setPreparingCheck(true);
    try {
      await openCheck(() => buildMentorCheck(run.id, index));
    } finally {
      setPreparingCheck(false);
    }
  };
  const selectCheck = (index: number) => run.progress[index].has_check
    ? void openCheck(() => selectMentorCheck(run.id, index)) : void startCheck(index);
  const focusCheck = () => requestAnimationFrame(() => checkHeading.current?.focus());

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
  const stage = reviewQuestion === "practice" || (!reviewQuestion && question?.id === "practice") ? 1
    : reviewQuestion === "reassessment" || question?.id === "reassessment" ? 2 : 0;
  const map = (
    <SkillMap run={run} selected={selectedIndex} busy={busy} compact={Boolean(run.review_topic)} onSelect={(index) => {
      setSelectedSkill(index);
      requestAnimationFrame(() => {
        (index === run.assessment_index && run.review_topic ? checkHeading : waypointHeading).current?.focus();
      });
    }} />
  );

  return (
    <section>
      <header className="arena-workspace-header mb-6 flex flex-wrap items-end justify-between gap-3 px-4 py-4 sm:mb-8 sm:px-6 sm:py-5">
        <div className="min-w-0">
          <p className="arena-muted mb-2 text-sm font-semibold">Preparing for</p>
          <h1 ref={goalHeading} tabIndex={-1} className="arena-title break-words text-4xl sm:text-6xl">{run.subject}</h1>
          {run.syllabus_title && <p className="arena-muted mt-2 break-words text-sm">{run.syllabus_title}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {run.review_topic && <a href="#skill-map-title" className="arena-link inline-block lg:hidden">View skill map</a>}
          <button type="button" disabled={busy} onClick={reset}
            className="arena-link">Change course</button>
        </div>
      </header>

      {canReview && !reviewQuestion && (
        <section aria-label="Review with Ana" className="arena-sheet mb-5 flex flex-wrap items-center justify-between gap-4 p-5">
          <p>Ask Ana what to revise and how to study it.</p>
          <button type="button" className={`arena-action ${btnPrimary}`} disabled={busy}
            onClick={() => void openReview(() => onReview(run.id))}>Continue with Ana</button>
        </section>
      )}

      {!run.review_topic && map}
      <div className={`mt-5 grid items-start gap-5 ${run.review_topic ? "lg:grid-cols-[21rem_minmax(0,1fr)]" : ""}`}>
        <div className={`arena-sheet min-w-0 px-5 py-7 sm:px-9 sm:py-9 ${run.review_topic ? "lg:col-start-2 lg:row-start-1" : ""}`}>
          {preparingCheck ? (
            <div className="mb-4 rounded-xl bg-primary-soft px-4 py-3" role="status">
              <p className="font-semibold text-primary">Preparing and verifying your questions…</p>
              <div aria-hidden="true" className="mt-2 h-1 overflow-hidden rounded-full bg-white">
                <div className="indeterminate-bar h-full w-1/4 rounded-full bg-primary" />
              </div>
            </div>
          ) : busy && !question && <p className="mb-4 text-muted" role="status">Updating your study plan…</p>}
          {error && <p className="mb-4 rounded-lg bg-danger-bg p-3 text-danger-fg" role="alert">{error}</p>}
          {material && (
            <section className="mb-6 rounded-2xl border border-line bg-bg p-4">
              <h2 className={h2}>{material.title}</h2>
              <p className="mt-2 text-sm text-muted">PDF analysis · {material.analysis_source}</p>
              <ul className="mt-2 list-disc pl-5 text-sm">
                {material.concepts.map((concept) => <li key={concept.id}>{concept.label.en}</li>)}
              </ul>
              <button type="button" className="mt-3 min-h-11 font-semibold text-primary underline" onClick={() => setMaterial(null)}>Close material</button>
            </section>
          )}

          {showCheck && (
            <section aria-labelledby="mentor-check" key={checkTitle} className="journey-enter">
              <p className="mb-2 font-semibold text-primary">{activeSubject}</p>
              <h2 id="mentor-check" ref={checkHeading} tabIndex={-1} className="arena-title text-3xl sm:text-4xl">{checkTitle}</h2>
              <p className="mt-2 break-words text-muted">{run.review_topic}</p>
              {!activeProgress?.complete && (
                <ol aria-label="Skill check stages" className="arena-stages mt-5 mb-6 max-w-lg">
                  {["Check", "Practice", "Reassess"].map((label, index) => (
                    <li key={label} aria-current={stage === index ? "step" : undefined} data-reached={index <= stage}>{label}</li>
                  ))}
                </ol>
              )}

              {reviewQuestion && (
                <div className="arena-review mt-5 max-w-2xl p-4 sm:p-6" data-result={reviewed?.correct ?? undefined}>
                  {reviewed?.correct === true && (
                    <div className="arena-burst" aria-hidden="true"><span /><span /><span /><span /><span /><span /></div>
                  )}
                  {reviewed ? <AnswerResult answer={reviewed} animate /> : feedbackError ? (
                    <div>
                      <p role="alert" className="text-danger-fg">{feedbackError}</p>
                      <button type="button" className="mt-2 min-h-11 font-semibold text-primary underline" onClick={() => setFeedbackRetry((value) => value + 1)}>Reload feedback</button>
                    </div>
                  ) : <p role="status" className="text-muted">Loading answer feedback…</p>}
                  {citation && <PageSource title="Supporting passage" courseId={sourceCourse} evidence={citation} />}
                  <button type="button" disabled={!reviewed && !feedbackError} className={"arena-action mt-5 " + btnPrimary} onClick={() => {
                    setReviewQuestion(null);
                    focusCheck();
                  }}>{question?.id === "reassessment" ? "Try a fresh question" : question ? "Continue" : "See check results"}</button>
                </div>
              )}

              {!reviewQuestion && run.evidence.length > 0 && (
                <div className="mt-5 max-w-2xl border-l-2 border-primary bg-primary-soft px-4 py-3">
                  {activeProgress?.complete && <p className="font-semibold">{activeProgress.state === "demonstrated"
                    ? "You demonstrated the skills sampled in this check." : "This skill still needs practice."}</p>}
                  {run.findings.length > 0 && <p className="text-sm">Initial finding · {run.findings.map((finding) => findingLabels[finding]).join(" · ")}</p>}
                  {activeProgress?.state === "demonstrated" && run.evidence.some((answer) => answer.question_id === "reassessment" && answer.correct) && (
                    <p className="mt-2 flex items-center gap-2 font-semibold text-primary">
                      <Icon name="check" size={17} /> Demonstrated on a fresh question
                    </p>
                  )}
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
                <form key={question.id} className="arena-question mt-6 max-w-2xl" onSubmit={(event) => {
                  event.preventDefault();
                  if (choice !== null) void submitAnswer(choice);
                }}>
                  <fieldset disabled={busy} className="min-w-0">
                    <legend lang={question.language} className="max-w-full whitespace-pre-wrap break-words text-xl font-semibold">{question.prompt}</legend>
                    <div className="arena-options mt-4" data-short={question.choices.every((label) => label.length < 48)}>
                      {question.choices.map((label, index) => (
                        <label key={label} className="arena-option" data-selected={choice === index}>
                          <input className="sr-only" type="radio" name="mentor-choice" checked={choice === index} onChange={() => setChoice(index)} />
                          <span className="arena-option-letter" aria-hidden="true">{"ABC"[index]}</span>
                          <span lang={question.language} className="min-w-0 whitespace-pre-wrap break-words">{label}</span>
                          {choice === index && <span className="arena-option-selected" aria-hidden="true"><Icon name="check" size={15} /></span>}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div className="mt-5 flex flex-wrap items-center gap-4">
                    <button className={"arena-action " + btnPrimary} disabled={busy || choice === null} type="submit">{busy ? "Checking answer…" : "Check answer"}</button>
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
                <details className="mt-6 max-w-2xl border-t border-line pt-3">
                  <summary className="cursor-pointer font-semibold">Previous answers</summary>
                  {feedbackData.answers.map((answer) => <AnswerResult key={answer.question_id} answer={answer} />)}
                  {feedbackData.reflection && <p className="mt-4 border-t border-line pt-3 text-sm">
                    <strong>Your reflection</strong> <span className="text-muted">{feedbackData.reflection}</span>
                  </p>}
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

          <details key={showCheck ? "current-material" : selectedIndex} open={!showCheck} className={showCheck ? "mt-8 border-t border-line pt-4" : ""}>
            <summary className="cursor-pointer font-semibold">{showCheck ? "Materials for this skill" : "Selected skill"}</summary>
            <ul className="mt-2">
              {run.prerequisites.map((prerequisite, index) => {
                if (index !== selectedIndex) return null;
                const progress = run.progress[index];
                return (
                  <li key={prerequisite.subject} className="min-w-0 py-5">
                    <h3 ref={waypointHeading} tabIndex={-1} className="arena-title break-words text-3xl">{prerequisite.subject}</h3>
                    <p className="mt-1 max-w-prose text-muted">{prerequisite.reason}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                      {(!progress.has_check || (run.materials[index] && progress.can_generate)) && (
                        <button type="button" className={"arena-action " + btnPrimary} disabled={busy} onClick={() => void startCheck(index)}>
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

        {run.review_topic && <aside aria-label="Study plan" className="min-w-0 lg:col-start-1 lg:row-start-1">{map}</aside>}
      </div>
    </section>
  );
}
