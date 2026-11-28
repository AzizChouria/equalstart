// Step 4 (minimum slice): ONE diagnostic question → answer (+ optional reasoning) → feedback.
// Not yet: language follow-up, evidence/finding, next questions, student creation. Fixtures only for now.
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { getNextQuestion, submitDiagnosticAnswer, usingFixtures } from "../api/client";
import type { CourseQuestion, DiagnosticResult } from "../api/course-types";
import { Markdown } from "../components/Markdown";
import { describeError } from "../lib/errors";
import { usePrefs } from "../lib/prefs";

const STUDENT_ID = "fixture-student"; // TODO: real id once POST /students is wired

function Feedback({ result }: { result: DiagnosticResult }) {
  const tone =
    result.correct === true ? { box: "border-ok-line bg-ok-bg text-ok-fg", title: "✓ Correct" }
    : result.correct === false ? { box: "border-warn-line bg-warn-bg text-warn-fg", title: "Not quite yet" }
    : { box: "border-idle-line bg-idle-bg text-idle-fg", title: "Couldn't evaluate — try rephrasing" };
  return (
    <div className={`mt-4 rounded-md border-2 p-4 ${tone.box}`} role="status">
      <p className="font-bold">{tone.title}</p>
      {/* correct: null means "couldn't evaluate", never "wrong" */}
      {result.correct !== null && <div className="mt-2 text-ink"><Markdown text={result.feedback_md} /></div>}
    </div>
  );
}

export function Diagnostic() {
  const uid = useId();
  const { announce } = usePrefs();
  const [question, setQuestion] = useState<CourseQuestion | null | undefined>(undefined); // undefined = loading
  const [loadError, setLoadError] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [reasoning, setReasoning] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<DiagnosticResult | null>(null);
  // One submission_id per submit; reused when the same submit is retried after an error.
  const submissionId = useRef<string | null>(null);

  useEffect(() => {
    let live = true;
    getNextQuestion(STUDENT_ID)
      .then((q) => live && setQuestion(q))
      .catch((e) => { if (live) { const m = describeError(e); setLoadError(m); announce(m, "assertive"); } });
    return () => { live = false; };
  }, [announce]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!question || pending) return;
    const text = answer.trim();
    if (!text) { setFieldError("Please enter an answer."); announce("Please enter an answer.", "assertive"); return; }
    let value: string | number = text;
    if (question.answer_format === "number") {
      const n = Number(text.replace(",", "."));
      if (Number.isNaN(n)) { setFieldError("Please enter a number."); announce("Please enter a number.", "assertive"); return; }
      value = n;
    }
    setFieldError(null); setSubmitError(null); setPending(true);
    submissionId.current ??= crypto.randomUUID();
    try {
      const r = await submitDiagnosticAnswer(STUDENT_ID, {
        submission_id: submissionId.current,
        question_id: question.question_id,
        answer: value,
        reasoning: reasoning.trim() || null,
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
      <h1 id={`${uid}-h`} className="text-2xl font-bold">Diagnostic</h1>
      {usingFixtures && (
        <p className="mt-3 max-w-3xl rounded-md border-2 border-warn-line bg-warn-bg px-3 py-2 text-sm font-semibold text-warn-fg" role="note">
          Demo fixture — a canned question and canned feedback, not a real assessment.
        </p>
      )}

      {loadError && <p className="mt-4 max-w-2xl rounded-md bg-danger-bg px-4 py-3 font-semibold text-danger-fg" role="alert">{loadError}</p>}
      {question === undefined && !loadError && <p className="mt-4 text-muted" aria-busy="true">Loading your first question…</p>}
      {question === null && <p className="mt-4 text-muted">No more questions right now.</p>}

      {question && (
        <form onSubmit={submit} noValidate className="mt-4 max-w-2xl rounded-lg border border-line bg-surface p-5">
          <p className="text-sm font-semibold text-muted">Question 1 · tracing code</p>
          <div className="mt-2" lang={question.lang}><Markdown text={question.prompt_md} /></div>

          <div className="mt-5">
            {question.answer_format === "choice" && question.choices ? (
              <fieldset disabled={pending || result !== null}>
                <legend className="font-semibold">Your answer</legend>
                <div className="mt-2 flex flex-col gap-2">
                  {question.choices.map((c) => (
                    <label key={c} className="flex items-center gap-2">
                      <input type="radio" name={`${uid}-choice`} value={c} checked={answer === c} onChange={() => setAnswer(c)} />
                      {c}
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : (
              <div>
                <label htmlFor={`${uid}-ans`} className="font-semibold">Your answer{question.answer_format === "number" ? " (a number)" : ""}</label>
                <input
                  id={`${uid}-ans`}
                  type="text"
                  inputMode={question.answer_format === "number" ? "decimal" : "text"}
                  value={answer}
                  disabled={pending || result !== null}
                  onChange={(e) => { setAnswer(e.target.value); setFieldError(null); }}
                  aria-invalid={fieldError ? true : undefined}
                  aria-describedby={fieldError ? `${uid}-err` : undefined}
                  className="mt-1 block w-40 rounded-md border border-line bg-surface px-3 py-2"
                />
              </div>
            )}
            {fieldError && <p id={`${uid}-err`} className="mt-2 text-sm font-semibold text-danger-fg">{fieldError}</p>}
          </div>

          <div className="mt-4">
            <label htmlFor={`${uid}-why`} className="font-semibold">How did you get there? <span className="font-normal text-muted">(optional)</span></label>
            <textarea
              id={`${uid}-why`}
              rows={3}
              value={reasoning}
              disabled={pending || result !== null}
              onChange={(e) => setReasoning(e.target.value)}
              className="mt-1 w-full rounded-md border border-line bg-surface px-3 py-2"
            />
          </div>

          {result === null && (
            <button
              type="submit"
              disabled={pending}
              className="mt-5 rounded-md bg-primary px-5 py-2.5 font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-60"
            >
              {pending ? "Checking…" : "Submit answer"}
            </button>
          )}
          {submitError && <p className="mt-3 rounded-md bg-danger-bg px-3 py-2 font-semibold text-danger-fg" role="alert">{submitError}</p>}
          {result && <Feedback result={result} />}
          {result && <p className="mt-4 text-sm text-muted">More questions, the language follow-up and the evidence view come in the next steps.</p>}
        </form>
      )}
    </section>
  );
}
