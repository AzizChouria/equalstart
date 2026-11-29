// Step 6: the learning module — practice with progressive hints → reflection → a fresh reassessment question.
// The phase comes from the server (module.phase); this screen only renders it. Answers never reach the browser.
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { getProgress, submitAttempt, submitReassessment, submitReflection, usingFixtures } from "../api/client";
import type { CourseConcept, CourseQuestion, ModuleAttemptResult, ModuleResponse, ReassessmentResult } from "../api/course-types";
import { AnswerInput } from "../components/AnswerInput";
import { Icon } from "../components/Icon";
import { Markdown } from "../components/Markdown";
import { describeError } from "../lib/errors";
import { usePrefs } from "../lib/prefs";
import { btnPrimary, btnSecondary, field, h1, h2, panel } from "../lib/ui";

const MAX_HINTS = 3;

/** Hint texts already shown, kept per module so they survive a reload in this tab (the server only keeps the count). */
const hintKey = (id: string) => `equalstart.hints.${id}`;
const loadHints = (id: string): string[] => {
  try { const v = JSON.parse(window.sessionStorage.getItem(hintKey(id)) ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; }
};
const saveHints = (id: string, hints: string[]) => { try { window.sessionStorage.setItem(hintKey(id), JSON.stringify(hints)); } catch { /* ignore */ } };

/** Practice → reflection → reassessment run in order; this says how far the module has got. */
const order = { practice: 0, reflect: 1, reassess: 2, done: 3 } as const;

function ResultBox({ correct, children }: { correct: boolean | null; children: React.ReactNode }) {
  const tone = correct === true ? "border-ok-line bg-ok-bg text-ok-fg" : correct === false ? "border-warn-line bg-warn-bg text-warn-fg" : "border-idle-line bg-idle-bg text-idle-fg";
  const icon = correct === true ? "check" : correct === false ? "alert" : "help";
  const title = correct === true ? "Correct" : correct === false ? "Not quite yet" : "Couldn't evaluate this answer";
  return (
    <div role="status" className={`mt-5 rounded-xl border-2 p-4 ${tone}`}>
      <p className="flex items-center gap-2 font-semibold"><Icon name={icon} size={20} />{title}</p>
      <div className="mt-2 text-ink">{children}</div>
    </div>
  );
}

interface Props {
  module: ModuleResponse | null;
  concept: CourseConcept | undefined;
  /** The three navigation callbacks are optional: inside Ana's chat there is no other step to go to. */
  onPriorities?: () => void;
  onProgress?: () => void;
  onNewRun?: () => void;
  onModuleChange: (module: ModuleResponse) => void;
}

const stage = {
  practice: "Practice is open. Enter your answer under Your turn.",
  reflect: "Practice is finished. Write your reflection to unlock a fresh question.",
  reassess: "Your reflection is saved. Answer the fresh question below.",
  done: "This module is complete. Open Progress to review your results or try another learner.",
};

export function Learn({ module: mod, concept, onPriorities, onProgress, onNewRun, onModuleChange }: Props) {
  const uid = useId();
  const { announce } = usePrefs();

  // Practice
  const [answer, setAnswer] = useState("");
  const [reasoning, setReasoning] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [last, setLast] = useState<ModuleAttemptResult | null>(null);
  const [hints, setHints] = useState<string[]>(() => (mod ? loadHints(mod.module_id) : []));
  // Reflection
  const [reflection, setReflection] = useState("");
  const [reflectError, setReflectError] = useState<string | null>(null);
  const [reflecting, setReflecting] = useState(false);
  const [ack, setAck] = useState<string | null>(null);
  // Reassessment
  const reQuestion = mod?.reassessment;
  const [reAnswer, setReAnswer] = useState("");
  const [reFieldError, setReFieldError] = useState<string | null>(null);
  const [reassessing, setReassessing] = useState(false);
  const [reError, setReError] = useState<string | null>(null);
  const [reResult, setReResult] = useState<ReassessmentResult | null>(null);
  const [savedGrade, setSavedGrade] = useState<boolean | undefined>();

  // A new submission_id for every genuinely new submit (the backend replays the old result for a reused id);
  // reused only when the SAME payload is retried after an error.
  const practiceSub = useRef<{ key: string; id: string } | null>(null);
  const reflectSub = useRef<{ key: string; id: string } | null>(null);
  const reassessSub = useRef<{ key: string; id: string } | null>(null);
  const practiceInput = useRef<HTMLInputElement>(null);
  const reflectInput = useRef<HTMLTextAreaElement>(null);
  const reassessInput = useRef<HTMLInputElement>(null);
  const reassessHeading = useRef<HTMLHeadingElement>(null);
  const completeHeading = useRef<HTMLHeadingElement>(null);

  const moduleId = mod?.module_id;
  const studentId = mod?.student_id;
  const reassessmentId = reQuestion?.question_id;
  useEffect(() => {
    if (!studentId || !reassessmentId) return;
    let live = true;
    // A reload restores the module from the server; fetch its saved summaries as well.
    getProgress(studentId)
      .then((progress) => {
        if (!live) return;
        const saved = progress.reflections.find((r) => r.module_id === moduleId);
        if (saved) setReflection(saved.text);
        const grade = progress.reassessment.find((r) => r.question_id === reassessmentId && r.correct !== null);
        if (grade?.correct != null) setSavedGrade(grade.correct);
      })
      .catch(() => { /* Saved summaries are optional for answering the current question. */ });
    return () => { live = false; };
  }, [moduleId, studentId, reassessmentId]);

  if (!mod) {
    return (
      <section aria-labelledby={`${uid}-h`}>
        <h1 id={`${uid}-h`} className={h1}>Learn</h1>
        <p className="mt-2 max-w-prose text-muted">Pick a concept from your priorities to start its learning module.</p>
        {onPriorities && <button type="button" onClick={onPriorities} className={`mt-6 ${btnSecondary}`}>Back to priorities</button>}
      </section>
    );
  }

  const current = mod;
  const q = current.challenge;
  const phase = order[mod.phase];
  const name = concept?.label.en ?? mod.concept_id;
  const german = concept?.label.de;
  const hintsUsed = last?.hints_used ?? mod.hints_used;
  const mid = mod.module_id;

  /** Validate and parse an answer for `question`; returns null (and sets the error) when it isn't usable. */
  function parse(question: CourseQuestion, raw: string, setErr: (m: string | null) => void, focus: () => void): string | number | null {
    const text = raw.trim();
    if (!text) { const m = question.answer_format === "choice" ? "Please choose an answer." : "Please enter an answer."; setErr(m); announce(m, "assertive"); focus(); return null; }
    if (question.answer_format === "number") {
      const n = Number(text.replace(",", "."));
      if (!Number.isFinite(n)) { const m = "Please enter a number."; setErr(m); announce(m, "assertive"); focus(); return null; }
      return n;
    }
    return text;
  }

  async function submitPractice(e: FormEvent) {
    e.preventDefault();
    if (pending || phase !== order.practice) return;
    const value = parse(q, answer, setFieldError, () => practiceInput.current?.focus());
    if (value === null) return;
    const why = reasoning.trim() || null;
    const key = JSON.stringify([q.question_id, value, why]);
    if (practiceSub.current?.key !== key) practiceSub.current = { key, id: crypto.randomUUID() };
    setFieldError(null); setSubmitError(null); setPending(true);
    try {
      const r = await submitAttempt(mid, { submission_id: practiceSub.current.id, question_id: q.question_id, answer: value, reasoning: why });
      practiceSub.current = null; // the next attempt is a new one, even with the same answer
      setLast(r);
      if (r.hint_md) setHints((h) => { const next = [...h, r.hint_md as string]; saveHints(mid, next); return next; });
      onModuleChange({ ...current, phase: r.next === "reflect" ? "reflect" : "practice", hints_used: r.hints_used });
      if (r.next === "reflect") {
        window.setTimeout(() => reflectInput.current?.focus(), 0);
      } else { setAnswer(""); window.setTimeout(() => practiceInput.current?.focus(), 0); }
      announce(r.next === "reflect" ? "Practice finished. Next, write a short reflection." : r.correct === false ? "Not quite yet. A hint is shown." : "We couldn't evaluate that answer.");
    } catch (err) {
      const m = describeError(err);
      setSubmitError(m); announce(m, "assertive");
    } finally {
      setPending(false);
    }
  }

  async function submitReflectionForm(e: FormEvent) {
    e.preventDefault();
    if (reflecting || phase !== order.reflect) return;
    const text = reflection.trim();
    if (!text) { const m = "Please write a short reflection first."; setReflectError(m); announce(m, "assertive"); reflectInput.current?.focus(); return; }
    if (reflectSub.current?.key !== text) reflectSub.current = { key: text, id: crypto.randomUUID() };
    setReflectError(null); setReflecting(true);
    try {
      const r = await submitReflection(mid, { submission_id: reflectSub.current.id, text });
      setAck(r.ack_md);
      onModuleChange({ ...current, phase: "reassess", reassessment: r.reassessment });
      announce("Reflection saved. A fresh question is ready.");
      window.setTimeout(() => reassessHeading.current?.focus(), 0);
    } catch (err) {
      const m = describeError(err);
      setReflectError(m); announce(m, "assertive");
    } finally {
      setReflecting(false);
    }
  }

  async function submitReassess(e: FormEvent) {
    e.preventDefault();
    if (reassessing || phase !== order.reassess || !reQuestion) return;
    const value = parse(reQuestion, reAnswer, setReFieldError, () => reassessInput.current?.focus());
    if (value === null) return;
    // Edited answer → fresh submission_id; the same answer retried after an error → the same id.
    const key = JSON.stringify([reQuestion.question_id, value]);
    if (reassessSub.current?.key !== key) reassessSub.current = { key, id: crypto.randomUUID() };
    setReFieldError(null); setReError(null); setReassessing(true);
    try {
      const r = await submitReassessment(mid, { submission_id: reassessSub.current.id, question_id: reQuestion.question_id, answer: value });
      setReResult(r);
      if (r.correct === null) {
        reassessSub.current = null; // ungradeable: the same question stays open, a changed answer gets a new id
        announce("We couldn't evaluate that answer. The same question is still open.");
      } else {
        onModuleChange({ ...current, phase: "done" });
        announce(r.correct ? "Correct. The module is complete." : "Not quite yet. The module is complete.");
        window.setTimeout(() => completeHeading.current?.focus(), 0);
      }
    } catch (err) {
      const m = describeError(err);
      setReError(m); announce(m, "assertive");
    } finally {
      setReassessing(false);
    }
  }

  const practiceDone = phase > order.practice;
  const reflectSaved = phase > order.reflect;
  const complete = phase === order.done;
  const grade = reResult?.correct ?? savedGrade;
  const Practice = practiceDone ? "div" : "form";

  return (
    <section aria-labelledby={`${uid}-h`}>
      <h1 id={`${uid}-h`} className={`${h1} break-words`}>Learn: {name}</h1>
      {german && <p className="text-muted" lang="de">{german}</p>}
      <p className="mt-3 max-w-3xl rounded-lg border border-line bg-primary-soft px-4 py-3 font-semibold" role="status">{stage[mod.phase]}</p>
      {!complete && onProgress && <button type="button" onClick={onProgress} disabled={pending || reflecting || reassessing} className={`mt-3 ${btnSecondary}`}>View progress so far</button>}
      {usingFixtures && (
        <p className="mt-3 max-w-3xl rounded-lg border-2 border-warn-line bg-warn-bg px-3 py-2 text-sm font-semibold text-warn-fg" role="note">
          Demo fixture — canned explanation, exercises and hints, not a real assessment.
        </p>
      )}

      <ol aria-label="Steps in this module" className="mt-6 flex flex-wrap items-center gap-2">
        {["Practice", "Explain it", "Fresh question"].map((label, i) => {
          const state = phase > i ? "done" : phase === i ? "current" : "todo";
          return (
            <li key={label} aria-current={state === "current" ? "step" : undefined}
              className={`inline-flex items-center gap-2 rounded-full border-2 px-3 py-1 text-sm font-bold ${
                state === "done" ? "border-primary bg-primary text-primary-fg" : state === "current" ? "border-primary bg-primary-soft text-primary" : "border-line text-muted"}`}>
              {state === "done" ? <Icon name="check" size={14} /> : <span aria-hidden="true">{i + 1}</span>}
              {label}{state === "done" && <span className="sr-only"> (done)</span>}
            </li>
          );
        })}
      </ol>

      <div className="mt-6 grid max-w-3xl gap-4">
        <details className={panel} key={practiceDone ? "review" : "lesson"} open={!practiceDone}>
          <summary className="cursor-pointer font-bold">Explanation and worked example</summary>
          <div className="mt-3"><Markdown text={mod.explanation_md} /></div>
          <h2 className={`mt-4 ${h2} !text-lg`}>Worked example</h2>
          <div className="mt-2"><Markdown text={mod.example_md} /></div>
        </details>

        {/* 1 · Practice */}
        <Practice {...(!practiceDone ? { onSubmit: submitPractice, noValidate: true } : {})} className={panel}>
          <h2 className={`${h2} !text-lg`}>1 · Your turn</h2>
          {!practiceDone && (
            <>
              <div className="mt-2 text-lg leading-snug" lang={q.lang}><Markdown text={q.prompt_md} /></div>
              <div className="mt-4">
                <AnswerInput question={q} value={answer} onChange={(v) => { setAnswer(v); setFieldError(null); }} disabled={pending} error={fieldError} inputRef={practiceInput} />
              </div>
              <div className="mt-4">
                <label htmlFor={`${uid}-why`} className="font-semibold">How did you work it out? <span className="font-normal text-muted">(optional)</span></label>
                <textarea id={`${uid}-why`} name="reasoning" autoComplete="off" rows={2} value={reasoning} disabled={pending}
                  onChange={(e) => setReasoning(e.target.value)} className={`mt-1 ${field}`} />
              </div>
              <button type="submit" disabled={pending} className={`mt-5 ${btnPrimary}`}>{pending ? "Checking…" : last ? "Try again" : "Submit answer"}</button>
              {submitError && <p className="mt-3 rounded-lg border border-danger-fg bg-danger-bg px-3 py-2 font-semibold text-danger-fg" role="alert">{submitError}</p>}
            </>
          )}
          {last && <ResultBox correct={last.correct}><Markdown text={last.feedback_md} /></ResultBox>}
          {hints.length > 0 && (
            <div className="mt-4">
              <h3 className="font-semibold">Hints <span className="font-normal text-muted">({hintsUsed} of {MAX_HINTS} used)</span></h3>
              <ol className="mt-2 flex flex-col gap-2">
                {hints.map((h, i) => (
                  <li key={i} className="flex gap-2 rounded-lg border border-line bg-idle-bg px-3 py-2 text-sm">
                    <Icon name="info" size={18} className="mt-0.5" />
                    <span><strong>Hint {i + 1}:</strong> <Markdown text={h} /></span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {practiceDone && <p className="mt-4 flex items-center gap-2 text-sm font-semibold"><Icon name="check" size={18} />Practice finished</p>}
        </Practice>

        {/* 2 · Reflection */}
        {practiceDone && !reflectSaved && (
          <form onSubmit={submitReflectionForm} noValidate className={panel}>
            <h2 className={`${h2} !text-lg`}>2 · Explain it in your own words</h2>
            <p className="mt-2 text-muted">What rule did you use? A sentence or two is enough.</p>
            <label htmlFor={`${uid}-reflect`} className="mt-3 block font-semibold">Your reflection</label>
            <textarea
              ref={reflectInput}
              id={`${uid}-reflect`}
              name="reflection"
              autoComplete="off"
              rows={3}
              value={reflection}
              disabled={reflecting}
              onChange={(e) => { setReflection(e.target.value); setReflectError(null); }}
              aria-invalid={reflectError ? true : undefined}
              aria-describedby={reflectError ? `${uid}-rerr` : undefined}
              placeholder="For example: I first work out the right-hand side with the old value…"
              className={`mt-1 ${field}`}
            />
            {reflectError && <p id={`${uid}-rerr`} className="mt-2 rounded-lg border border-danger-fg bg-danger-bg px-3 py-2 text-sm font-semibold text-danger-fg" role="alert">{reflectError}</p>}
            <button type="submit" disabled={reflecting} className={`mt-4 ${btnPrimary}`}>{reflecting ? "Saving…" : "Save reflection"}</button>
          </form>
        )}
        {reflectSaved && (
          <div className={panel}>
            <h2 className={`${h2} !text-lg`}>2 · Reflection saved</h2>
            {reflection && <blockquote className="mt-2 whitespace-pre-wrap break-words text-muted">{reflection}</blockquote>}
            {ack && <div className="mt-2"><Markdown text={ack} /></div>}
          </div>
        )}

        {/* 3 · Fresh reassessment */}
        {reflectSaved && !complete && reQuestion && (
          <form onSubmit={submitReassess} noValidate className={panel}>
            <h2 ref={reassessHeading} tabIndex={-1} className={`${h2} !text-lg`}>3 · A fresh question</h2>
            <p className="mt-1 text-sm text-muted">A new question on the same idea — no hints this time.</p>
            <div className="mt-3 text-lg leading-snug" lang={reQuestion.lang}><Markdown text={reQuestion.prompt_md} /></div>
            <div className="mt-4">
              <AnswerInput question={reQuestion} value={reAnswer} onChange={(v) => { setReAnswer(v); setReFieldError(null); }} disabled={reassessing} error={reFieldError} inputRef={reassessInput} />
            </div>
            <button type="submit" disabled={reassessing} className={`mt-5 ${btnPrimary}`}>{reassessing ? "Checking…" : "Submit answer"}</button>
            {reError && <p className="mt-3 rounded-lg border border-danger-fg bg-danger-bg px-3 py-2 font-semibold text-danger-fg" role="alert">{reError}</p>}
            {reResult && <ResultBox correct={reResult.correct}><Markdown text={reResult.feedback_md} /></ResultBox>}
          </form>
        )}

        {/* Done */}
        {complete && (
          <div className="rounded-xl border-2 border-primary bg-primary-soft p-5">
            <h2 ref={completeHeading} tabIndex={-1} className={`${h2} !text-lg`}>Module complete</h2>
            {grade !== undefined && (
              <p className="mt-2 flex items-center gap-2 font-semibold">
                <Icon name={grade ? "check" : "alert"} size={20} />
                {name}: {grade ? "Demonstrated" : "Needs practice"}
              </p>
            )}
            {reResult && <div className="mt-2"><Markdown text={reResult.feedback_md} /></div>}
            <div className="mt-4 flex flex-wrap gap-3">
              {onProgress && <button type="button" onClick={onProgress} className={btnPrimary}>See your progress</button>}
              {onNewRun && <button type="button" onClick={onNewRun} className={btnSecondary}>Try another learner</button>}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
