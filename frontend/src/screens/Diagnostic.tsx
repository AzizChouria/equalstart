// Step 4 (minimum slice): render the student's current_question → submit the answer → show the returned feedback.
// Not yet: follow-ups, next questions, findings/evidence, priorities.
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { getNextQuestion, submitDiagnosticAnswer, usingFixtures } from "../api/client";
import type { CourseQuestion, DiagnosticResult, StudentResponse } from "../api/course-types";
import { inline, Markdown } from "../components/Markdown";
import { describeError } from "../lib/errors";
import { usePrefs } from "../lib/prefs";
import { btnPrimary, field, h1, panel } from "../lib/ui";
import { Icon } from "../components/Icon";

function Feedback({ result }: { result: DiagnosticResult }) {
  const tone =
    result.correct === true ? { box: "border-ok-line bg-ok-bg text-ok-fg", title: "Correct", icon: "check" as const }
    : result.correct === false ? { box: "border-warn-line bg-warn-bg text-warn-fg", title: "Not quite yet", icon: "alert" as const }
    : { box: "border-idle-line bg-idle-bg text-idle-fg", title: "Couldn't evaluate this answer", icon: "help" as const };
  return (
    <div className={`mt-6 rounded-xl border-2 p-4 ${tone.box}`} role="status">
      <p className="flex items-center gap-2 font-semibold">
        <Icon name={tone.icon} size={20} />
        {tone.title}
      </p>
      {/* correct: null means "couldn't evaluate", never "wrong" */}
      <div className="mt-2 text-ink"><Markdown text={result.feedback_md} /></div>
    </div>
  );
}

/** Backend grades "A" or the full choice text; send the leading letter when the choice is lettered ("A. …"). */
const choiceValue = (c: string) => (/^[A-Z]\.\s/.test(c) ? c[0] : c);

export function Diagnostic({ student }: { student: StudentResponse }) {
  const uid = useId();
  const { announce } = usePrefs();
  // Ask the server for the current unanswered question (the one persisted for this student), so coming
  // back to this screen never shows a stale question. undefined = loading.
  const [question, setQuestion] = useState<CourseQuestion | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [reasoning, setReasoning] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<DiagnosticResult | null>(null);
  // One submission_id per distinct payload: reused when the SAME payload is retried after an error,
  // but a changed answer gets a fresh id (the backend answers 409 submission_conflict otherwise).
  const submission = useRef<{ key: string; id: string } | null>(null);
  const locked = pending || result !== null;
  const formRef = useRef<HTMLFormElement>(null);
  /** Move focus to the first answer control after a validation error. */
  const focusAnswer = () => formRef.current?.querySelector<HTMLInputElement>("input")?.focus();

  useEffect(() => {
    let live = true;
    getNextQuestion(student.student_id)
      .then((q) => live && setQuestion(q))
      .catch((e) => { if (live) { const m = describeError(e); setLoadError(m); announce(m, "assertive"); } });
    return () => { live = false; };
  }, [student.student_id, announce]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!question || locked) return;
    const text = answer.trim();
    if (!text) {
      const m = question.answer_format === "choice" ? "Please choose an answer." : "Please enter an answer.";
      setFieldError(m); announce(m, "assertive"); focusAnswer(); return;
    }
    let value: string | number = text;
    if (question.answer_format === "number") {
      const n = Number(text.replace(",", "."));
      if (!Number.isFinite(n)) { setFieldError("Please enter a finite number."); announce("Please enter a finite number.", "assertive"); focusAnswer(); return; }
      value = n;
    }
    const why = reasoning.trim() || null;
    const key = JSON.stringify([question.question_id, value, why]);
    if (submission.current?.key !== key) submission.current = { key, id: crypto.randomUUID() };
    setFieldError(null); setSubmitError(null); setPending(true);
    try {
      const r = await submitDiagnosticAnswer(student.student_id, {
        submission_id: submission.current.id,
        question_id: question.question_id,
        answer: value,
        reasoning: why,
      });
      setResult(r);
      announce(r.correct === true ? "Correct." : r.correct === false ? "Not quite yet." : "We couldn't evaluate that answer.");
    } catch (err) {
      const m = describeError(err);
      setSubmitError(m); announce(m, "assertive");
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby={`${uid}-h`}>
      <h1 id={`${uid}-h`} className={h1}>Diagnostic</h1>
      {usingFixtures && (
        <p className="mt-3 max-w-3xl rounded-lg border-2 border-warn-line bg-warn-bg px-3 py-2 text-sm font-semibold text-warn-fg" role="note">
          Demo fixture — a canned question and canned feedback, not a real assessment.
        </p>
      )}

      {loadError && <p className="mt-4 max-w-2xl rounded-xl border border-danger-fg bg-danger-bg px-4 py-3 font-semibold text-danger-fg" role="alert">{loadError}</p>}
      {question === undefined && !loadError && (
        <div className={`mt-4 max-w-2xl ${panel}`} aria-busy="true">
          <p className="text-muted">Loading your question…</p>
          <div aria-hidden="true" className="mt-4 flex flex-col gap-3">
            <div className="h-5 w-3/4 rounded bg-idle-bg" />
            <div className="h-11 rounded-lg bg-idle-bg" />
            <div className="h-11 rounded-lg bg-idle-bg" />
          </div>
        </div>
      )}
      {question === null && <p className="mt-4 max-w-prose text-muted">There is no question to answer right now.</p>}

      {question && (
        <form ref={formRef} onSubmit={submit} noValidate className={`mt-4 max-w-2xl ${panel}`}>
          <p className="text-sm font-semibold text-muted">Question</p>
          <div className="mt-2 text-xl font-medium leading-snug" lang={question.lang}><Markdown text={question.prompt_md} /></div>

          <div className="mt-5">
            {question.answer_format === "choice" && question.choices ? (
              <fieldset disabled={locked} aria-describedby={fieldError ? `${uid}-err` : undefined}>
                <legend className="font-semibold">Your answer</legend>
                <div className="mt-2 flex flex-col gap-2">
                  {question.choices.map((c) => (
                    <label
                      key={c}
                      className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border-2 px-3 py-2 transition-colors duration-150 ${
                        answer === choiceValue(c) ? "border-primary bg-primary-soft" : "border-control hover:bg-primary-soft"
                      }`}
                    >
                      <input
                        type="radio"
                        name={`${uid}-choice`}
                        value={choiceValue(c)}
                        checked={answer === choiceValue(c)}
                        onChange={() => { setAnswer(choiceValue(c)); setFieldError(null); }}
                      />
                      <span lang={question.lang}>{inline(c)}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : (
              <div>
                <label htmlFor={`${uid}-ans`} className="font-semibold">Your answer{question.answer_format === "number" ? " (a number)" : ""}</label>
                <input
                  id={`${uid}-ans`}
                  name="answer"
                  autoComplete="off"
                  spellCheck={false}
                  type="text"
                  inputMode={question.answer_format === "number" ? "decimal" : "text"}
                  value={answer}
                  disabled={locked}
                  onChange={(e) => { setAnswer(e.target.value); setFieldError(null); }}
                  aria-invalid={fieldError ? true : undefined}
                  aria-describedby={fieldError ? `${uid}-err` : undefined}
                  className={`mt-1 block !w-40 ${field}`}
                />
              </div>
            )}
            {fieldError && <p id={`${uid}-err`} className="mt-2 text-sm font-semibold text-danger-fg" role="alert">{fieldError}</p>}
          </div>

          <div className="mt-4">
            <label htmlFor={`${uid}-why`} className="font-semibold">How did you get there? <span className="font-normal text-muted">(optional)</span></label>
            <textarea
              id={`${uid}-why`}
              name="reasoning"
              autoComplete="off"
              rows={3}
              value={reasoning}
              disabled={locked}
              onChange={(e) => setReasoning(e.target.value)}
              className={`mt-1 ${field}`}
            />
          </div>

          {result === null && (
            <button
              type="submit"
              disabled={pending}
              className={`mt-6 ${btnPrimary}`}
            >
              {pending ? "Checking…" : "Submit answer"}
            </button>
          )}
          {submitError && <p className="mt-3 rounded-lg border border-danger-fg bg-danger-bg px-3 py-2 font-semibold text-danger-fg" role="alert">{submitError}</p>}
          {result && <Feedback result={result} />}
          {result && <p className="mt-4 text-sm text-muted">Follow-up questions, findings and priorities come in the next steps.</p>}
        </form>
      )}
    </section>
  );
}
