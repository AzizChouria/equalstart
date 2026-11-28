// Step 6 (practice slice): the learning module. Explanation, worked example, then one practice question with
// progressive hints. After a correct answer — or three hints — the module moves on to the reflection
// (not built yet). Answers stay on the server; every hint comes from the API.
import { useId, useRef, useState, type FormEvent } from "react";
import { submitAttempt, usingFixtures } from "../api/client";
import type { CourseConcept, ModuleAttemptResult, ModuleResponse } from "../api/course-types";
import { Icon } from "../components/Icon";
import { Markdown } from "../components/Markdown";
import { describeError } from "../lib/errors";
import { usePrefs } from "../lib/prefs";
import { btnPrimary, btnSecondary, field, h1, h2, panel } from "../lib/ui";

const MAX_HINTS = 3;

interface Props {
  module: ModuleResponse | null;
  concept: CourseConcept | undefined;
  /** Go back to Priorities (no module yet). */
  onPriorities: () => void;
}

export function Learn({ module, concept, onPriorities }: Props) {
  const uid = useId();
  const { announce } = usePrefs();
  const [answer, setAnswer] = useState("");
  const [reasoning, setReasoning] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [last, setLast] = useState<ModuleAttemptResult | null>(null);
  const [hints, setHints] = useState<string[]>([]);
  const [done, setDone] = useState(module?.phase !== undefined && module.phase !== "practice");
  // A new submission_id for every genuinely new attempt (the backend replays the old result for a reused id);
  // reused only when the same attempt is retried after an error.
  const submission = useRef<{ key: string; id: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  if (!module) {
    return (
      <section aria-labelledby={`${uid}-h`}>
        <h1 id={`${uid}-h`} className={h1}>Learn</h1>
        <p className="mt-2 max-w-prose text-muted">Pick a concept from your priorities to start its learning module.</p>
        <button type="button" onClick={onPriorities} className={`mt-6 ${btnSecondary}`}>Back to priorities</button>
      </section>
    );
  }

  const q = module.challenge;
  const name = concept?.label.en ?? module.concept_id;
  const german = concept?.label.de;
  const hintsUsed = last?.hints_used ?? module.hints_used;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!module || pending || done) return;
    const text = answer.trim();
    if (!text) { const m = "Please enter an answer."; setFieldError(m); announce(m, "assertive"); inputRef.current?.focus(); return; }
    let value: string | number = text;
    if (q.answer_format === "number") {
      const n = Number(text.replace(",", "."));
      if (!Number.isFinite(n)) { const m = "Please enter a number."; setFieldError(m); announce(m, "assertive"); inputRef.current?.focus(); return; }
      value = n;
    }
    const why = reasoning.trim() || null;
    const key = JSON.stringify([q.question_id, value, why]);
    if (submission.current?.key !== key) submission.current = { key, id: crypto.randomUUID() };
    setFieldError(null); setSubmitError(null); setPending(true);
    try {
      const r = await submitAttempt(module.module_id, { submission_id: submission.current.id, question_id: q.question_id, answer: value, reasoning: why });
      submission.current = null; // the next attempt is a new one, even with the same answer
      setLast(r);
      if (r.hint_md) setHints((h) => [...h, r.hint_md as string]);
      if (r.next === "reflect") setDone(true);
      else { setAnswer(""); window.setTimeout(() => inputRef.current?.focus(), 0); }
      announce(r.correct === true ? "Correct." : r.correct === false ? "Not quite yet. A hint is shown." : "We couldn't evaluate that answer.");
    } catch (err) {
      const m = describeError(err);
      setSubmitError(m); announce(m, "assertive");
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby={`${uid}-h`}>
      <h1 id={`${uid}-h`} className={`${h1} break-words`}>Learn: {name}</h1>
      {german && <p className="text-muted" lang="de">{german}</p>}
      {usingFixtures && (
        <p className="mt-3 max-w-3xl rounded-lg border-2 border-warn-line bg-warn-bg px-3 py-2 text-sm font-semibold text-warn-fg" role="note">
          Demo fixture — canned explanation, exercise and hints, not a real assessment.
        </p>
      )}

      <div className="mt-6 grid max-w-3xl gap-4">
        <div className={panel}>
          <h2 className={`${h2} !text-lg`}>The idea</h2>
          <div className="mt-2"><Markdown text={module.explanation_md} /></div>
        </div>
        <div className={panel}>
          <h2 className={`${h2} !text-lg`}>A worked example</h2>
          <div className="mt-2"><Markdown text={module.example_md} /></div>
        </div>

        <form onSubmit={submit} noValidate className={panel}>
          <h2 className={`${h2} !text-lg`}>Your turn</h2>
          <div className="mt-2 text-lg leading-snug" lang={q.lang}><Markdown text={q.prompt_md} /></div>

          <div className="mt-4">
            <label htmlFor={`${uid}-ans`} className="font-semibold">Your answer{q.answer_format === "number" ? " (a number)" : ""}</label>
            <input
              ref={inputRef}
              id={`${uid}-ans`}
              name="answer"
              autoComplete="off"
              spellCheck={false}
              type="text"
              inputMode={q.answer_format === "number" ? "decimal" : "text"}
              value={answer}
              disabled={pending || done}
              onChange={(e) => { setAnswer(e.target.value); setFieldError(null); }}
              aria-invalid={fieldError ? true : undefined}
              aria-describedby={fieldError ? `${uid}-err` : undefined}
              className={`mt-1 block !w-40 ${field}`}
            />
            {fieldError && <p id={`${uid}-err`} className="mt-2 text-sm font-semibold text-danger-fg" role="alert">{fieldError}</p>}
          </div>

          <div className="mt-4">
            <label htmlFor={`${uid}-why`} className="font-semibold">How did you get there? <span className="font-normal text-muted">(optional)</span></label>
            <textarea id={`${uid}-why`} name="reasoning" autoComplete="off" rows={2} value={reasoning} disabled={pending || done}
              onChange={(e) => setReasoning(e.target.value)} className={`mt-1 ${field}`} />
          </div>

          {!done && (
            <button type="submit" disabled={pending} className={`mt-5 ${btnPrimary}`}>
              {pending ? "Checking…" : last ? "Try again" : "Submit answer"}
            </button>
          )}
          {submitError && <p className="mt-3 rounded-lg border border-danger-fg bg-danger-bg px-3 py-2 font-semibold text-danger-fg" role="alert">{submitError}</p>}

          {last && (
            <div
              role="status"
              className={`mt-5 rounded-xl border-2 p-4 ${last.correct === true ? "border-ok-line bg-ok-bg text-ok-fg" : last.correct === false ? "border-warn-line bg-warn-bg text-warn-fg" : "border-idle-line bg-idle-bg text-idle-fg"}`}
            >
              <p className="flex items-center gap-2 font-semibold">
                <Icon name={last.correct === true ? "check" : last.correct === false ? "alert" : "help"} size={20} />
                {last.correct === true ? "Correct" : last.correct === false ? "Not quite yet" : "Couldn't evaluate this answer"}
              </p>
              <div className="mt-2 text-ink"><Markdown text={last.feedback_md} /></div>
            </div>
          )}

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

          {done && (
            <div className="mt-5 rounded-xl border-2 border-primary bg-primary-soft p-4">
              <p className="flex items-center gap-2 font-semibold"><Icon name="check" size={20} />Practice finished</p>
              <p className="mt-1 text-sm">Next you will explain, in your own words, the rule you used. That part is not built yet.</p>
            </div>
          )}
        </form>
      </div>
    </section>
  );
}
