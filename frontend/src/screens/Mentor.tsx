import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { ApiError, answerMentorQuestion, attachMentorMaterial, buildMentorCheck, createMentorRun, getCourse, getMentorRun, selectMentorCheck } from "../api/client";
import type { CourseResponse, MentorFinding, MentorQuestionId, MentorRun } from "../api/course-types";
import arenaArtwork from "../assets/quiz-arena.jpg";
import { Icon } from "../components/Icon";
import { browserLanguage, translator } from "../lib/i18n";
import { MentorQuestionForm } from "../components/MentorQuestionForm";
import { PrerequisiteCard } from "../components/PrerequisiteCard";
import { ReadinessGraph } from "../components/ReadinessGraph";
import { PageSource } from "../components/PageSource";
import { STATE_LABEL } from "../lib/conceptState";
import { btnPrimary, btnSecondary, field, h1, h2, lead, panel } from "../lib/ui";
import { Upload } from "./Upload";

const KEY = "equalstart.mentor.run";

const checkpoints: Record<MentorQuestionId, string> = {
  foundation: "Target-relevant foundation",
  notation: "Java notation with French wording",
  terminology: "German course vocabulary",
  transfer: "Apply it in the target course",
  practice: "Bridge practice",
  reassessment: "Fresh transfer check",
};
const findingLabels: Record<MentorFinding, string> = {
  concept: "Review the foundation",
  notation: "Practise Java notation",
  terminology: "Review the German vocabulary",
  application: "Practise applying the skill",
  inconclusive: "Mixed answers · check the foundation again",
};

function MentorGraph({ run }: { run: MentorRun }) {
  const completed = Object.values(run.progress).filter((entry) => entry.complete).length;
  const nodes = run.prerequisites.map((p, index) => {
    const progress = run.progress[index];
    return { id: `prerequisite-${index}`, label: p.subject, state: progress.state,
             milestone: progress.complete ? "Check complete" : progress.has_check ? "Check in progress" : "No answers yet" };
  });
  return (
    <div className="mt-8">
      <ReadinessGraph nodes={nodes} target={run.subject} targetMilestone={`${completed} of ${run.prerequisites.length} checks complete`} headingId="mentor-graph" />
    </div>
  );
}

/** `onGoal`: Ana's chat takes over once the goal is entered (the goal page itself uses the Readiness Studio arena intro). */
export function Mentor({ onGoal }: { onGoal?: (subject: string) => Promise<void> } = {}) {
  const [subject, setSubject] = useState("");
  // The goal page of Ana's flow follows the browser's language (?lang=fr|de|en overrides it); the classic screen stays English.
  const language = onGoal ? browserLanguage() : "en";
  const t = translator(language);
  const [run, setRun] = useState<MentorRun | null>(null);
  const [savedId, setSavedId] = useState(() => (onGoal ? null : sessionStorage.getItem(KEY)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [uploadIndex, setUploadIndex] = useState<number | null>(null);
  const [uploadingSyllabus, setUploadingSyllabus] = useState(false);
  const [syllabus, setSyllabus] = useState<CourseResponse | null>(null);
  const [pascalBridge, setPascalBridge] = useState(false);
  const [material, setMaterial] = useState<CourseResponse | null>(null);
  const uploadToken = useRef(0);
  const uploadIndexToken = uploadToken.current;
  const question = run?.question;
  const isJava = subject.trim().toLowerCase() === "java";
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
    setRun(null); setSavedId(null); setError(""); setMaterial(null); setSubject(""); setSyllabus(null);
    setPascalBridge(false);
  }

  async function update(action: () => Promise<MentorRun>) {
    setBusy(true); setError("");
    try {
      const result = await action();
      sessionStorage.setItem(KEY, result.id);
      setSavedId(result.id);
      setRun(result);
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
    if (onGoal && subject.trim().length >= 2 && !busy) {
      setBusy(true); setError("");
      onGoal(subject.trim()).catch((e) => setError(e instanceof Error ? e.message : "Ana could not start.")).finally(() => setBusy(false));
    } else if (subject.trim().length >= 2 && !busy) {
      void update(() => createMentorRun(subject, syllabus?.course_id, isJava && pascalBridge ? "fr_pascal" : undefined));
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
    <div className="mentor-arena">
      <div className="arena-atmosphere" aria-hidden="true"
        style={{ "--arena-artwork": `url("${arenaArtwork}")` } as CSSProperties}>
        <i /><i /><i />
      </div>
      <section className="arena-hero" lang={language}>
        <h1 className="arena-title">{t("goal_h")}</h1>
        <p className="arena-muted mx-auto mt-4 max-w-lg text-base sm:text-lg">{t("goal_lead")}</p>
        <form className="arena-sheet p-5 sm:p-8" onSubmit={submitGoal}>
          <label htmlFor="target-subject" className="block font-semibold">{t("goal_label_subject")}</label>
          <input id="target-subject" maxLength={120} minLength={2} required autoComplete="off" value={subject}
            onChange={(e) => setSubject(e.target.value)} disabled={busy} className={`mt-2 ${field}`} placeholder={t("goal_placeholder")} />
          <div className="my-4 flex flex-wrap gap-2">
            {["Machine learning", "Java"].map((example) => (
              <button key={example} type="button" className={btnSecondary} disabled={busy} onClick={() => setSubject(example)}>{example}</button>
            ))}
          </div>
          {isJava && !onGoal && (
            <label className="mb-4 flex min-h-11 cursor-pointer items-center gap-2">
              <input type="checkbox" checked={pascalBridge} disabled={busy} onChange={(event) => setPascalBridge(event.target.checked)} />
              Use the French Pascal to German Java bridge
            </label>
          )}
          {!onGoal && (
            <div className="mb-4 border-t border-line pt-3">
              {syllabus && <p className="mb-2 font-semibold break-words text-muted">Target syllabus · {syllabus.title}</p>}
              <button type="button" disabled={busy}
                onClick={() => { uploadToken.current++; setUploadingSyllabus(true); }}
                className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary underline underline-offset-4">
                <Icon name="file" size={17} />{syllabus ? "Replace target syllabus" : "Add target syllabus (optional)"}
              </button>
              {syllabus && <button type="button" className="ml-3 min-h-11 text-sm text-primary underline" disabled={busy} onClick={() => setSyllabus(null)}>Remove syllabus</button>}
            </div>
          )}
          <button type="submit" disabled={busy || subject.trim().length < 2} className={`arena-action w-full ${btnPrimary}`}>
            {busy ? t("goal_finding") : t("goal_find")} <span aria-hidden="true">↗</span>
          </button>
          {busy && (
            <div aria-hidden="true" className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-primary-soft">
              <div className="indeterminate-bar h-full w-1/4 rounded-full bg-primary" />
            </div>
          )}
          {error && <p className="mt-3 text-danger-fg" role="alert">{error}</p>}
        </form>
        <p className="mt-6">
          <a href="#/onboarding" className="arena-link inline-flex items-center">{t("goal_original")}</a>
        </p>
      </section>
    </div>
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
      void update(() => answerMentorQuestion(run.id, question.id, answer, assessment_source, assessment_id));
    }
  };
  return (
    <section>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className={h1}>Get ready for {run.subject}</h1>
          <p className={lead}>{run.source === "reviewed" ? "Reviewed demo plan" : "AI-suggested prerequisites · check them against your syllabus"}</p>
          {run.syllabus_title && <p className="mt-2 text-muted">Target syllabus · {run.syllabus_title}</p>}
        </div>
        <button type="button" disabled={busy} onClick={reset} className={btnSecondary}>Change target subject</button>
      </div>
      <div className="skill-map skill-map-wide mt-7">
        <h2 className="arena-title text-2xl sm:text-3xl">What to know first</h2>
        <p className="arena-muted mt-2 text-sm">You can check any prerequisite, even if you’ve never taken a course in it. Add a PDF if you have one.</p>
        <ul className="skill-route mt-4 grid gap-3 sm:grid-cols-2">
          {run.prerequisites.map((p, index) => {
            const progress = run.progress[index];
            return <PrerequisiteCard key={p.subject} subject={p.subject} reason={p.reason} state={progress.state} status={STATE_LABEL[progress.state]} note={progress.next_action}>
              <div className="flex flex-wrap items-center gap-2">
                {(!progress.has_check || (run.materials[index] && progress.can_generate)) && (
                  <button type="button" className={`arena-action ${btnPrimary}`} disabled={busy} onClick={() => startCheck(index)}>
                    {run.materials[index] ? "Start check from PDF" : "Start check without a PDF"}
                  </button>
                )}
                {progress.can_generate && (
                  <button type="button" className={btnSecondary} disabled={busy} onClick={() => openPriorUpload(index)}>{run.materials[index] ? "Replace PDF" : "Add prior course PDF (optional)"}</button>
                )}
                {run.materials[index] && <button type="button" className="min-h-11 px-2 font-semibold underline" disabled={busy}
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
            </PrerequisiteCard>;
          })}
        </ul>
      </div>
      {busy && !question && <p className="mt-3 text-muted" role="status">Preparing your check…</p>}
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
          <h2 id="mentor-check" ref={checkHeading} tabIndex={-1} className={h2}>Check your readiness</h2>
          <p className="mt-2 text-muted">
            {run.assessment_source === "reviewed" ? "Previously saved demo questions"
              : activeProgress?.material_course_id ? "AI-generated questions from your material"
              : "AI-generated questions for your target course"} · {run.review_topic}
          </p>
          {run.assessment_evidence && <PageSource title="Source in your prior course"
            courseId={activeProgress?.material_course_id} evidence={run.assessment_evidence} />}
          {run.evidence.length > 0 && (
            <div className="mt-4 rounded-lg border border-line bg-idle-bg p-4" aria-live="polite">
              <p className="font-bold">{run.findings.length
                ? "Initial check · " + run.findings.map((finding) => findingLabels[finding]).join(" · ")
                : "You demonstrated the skills sampled in this check."}</p>
              <ul className="mt-2 list-disc pl-5 text-sm">
                {run.evidence.map((entry) => <li key={entry.question_id}>{checkpoints[entry.question_id]} · {entry.correct ? "Demonstrated" : "Needs practice"}</li>)}
              </ul>
              {run.target_connection && <p className="mt-3 text-sm">{run.target_connection}</p>}
              {activeProgress && <p className="mt-3 font-semibold">{activeProgress.next_action}</p>}
            </div>
          )}
          {run.lesson && <p className="mt-4">{run.lesson}</p>}
          {question && (
            <MentorQuestionForm key={question.id} question={question} heading={checkpoints[question.id]} busy={busy}
              onSubmit={submitAnswer} />
          )}
          {activeProgress?.complete && nextIndex >= 0 && (
            <button type="button" disabled={busy} onClick={() => selectNext(nextIndex)} className={`mt-5 ${btnPrimary}`}>
              Continue to {run.prerequisites[nextIndex].subject}
            </button>
          )}
        </section>
      )}
      <MentorGraph run={run} />
    </section>
  );
}
