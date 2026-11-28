// Step 7: your saved progress — what you showed at the start, your practice, your reflection, the fresh
// question, and what is still left to work on. Everything comes from GET /students/{sid}/progress.
import { useEffect, useId, useState } from "react";
import { getProgress, usingFixtures } from "../api/client";
import type { CourseConcept, ProgressResponse } from "../api/course-types";
import { Icon } from "../components/Icon";
import { describeError } from "../lib/errors";
import { usePrefs } from "../lib/prefs";
import { btnPrimary, h1, h2, panel } from "../lib/ui";

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** "3 correct, 1 not yet, 1 couldn't be evaluated" — a null result is never counted as wrong. */
function tally(records: { correct: boolean | null }[]) {
  const right = records.filter((r) => r.correct === true).length;
  const notYet = records.filter((r) => r.correct === false).length;
  const unknown = records.filter((r) => r.correct === null).length;
  return [`${right} correct`, `${notYet} not yet`, ...(unknown ? [`${unknown} couldn't be evaluated`] : [])].join(", ");
}

interface Props {
  studentId: string;
  concepts: CourseConcept[];
  onPriorities: () => void;
  onLearn: () => void;
}

export function Progress({ studentId, concepts, onPriorities, onLearn }: Props) {
  const uid = useId();
  const { announce } = usePrefs();
  const [data, setData] = useState<ProgressResponse | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const name = (id: string) => concepts.find((c) => c.id === id)?.label.en ?? id;

  useEffect(() => {
    let live = true;
    setError(null); setData(undefined);
    getProgress(studentId)
      .then((d) => live && setData(d))
      .catch((e) => { if (live) { const m = describeError(e); setError(m); announce(m, "assertive"); } });
    return () => { live = false; };
  }, [studentId, attempt, announce]);

  const reflection = data?.reflections[0];
  const fresh = data?.reassessment.filter((r) => r.correct !== null).at(-1);
  const moduleConcept = reflection?.concept_id ?? data?.practised[0]?.concept_id ?? data?.reassessment[0]?.concept_id;
  const byConcept = new Map<string, { correct: boolean | null }[]>();
  data?.initial_evidence.forEach((r) => byConcept.set(r.concept_id, [...(byConcept.get(r.concept_id) ?? []), r]));

  return (
    <section aria-labelledby={`${uid}-h`}>
      <h1 id={`${uid}-h`} className={h1}>Your progress</h1>
      <p className="mt-2 max-w-prose text-muted">Everything here is what you actually answered and wrote, saved with the time you did it.</p>
      {usingFixtures && (
        <p className="mt-3 max-w-3xl rounded-lg border-2 border-warn-line bg-warn-bg px-3 py-2 text-sm font-semibold text-warn-fg" role="note">
          Demo fixture — progress from canned questions, not a real assessment.
        </p>
      )}

      {error && (
        <div className="mt-4 max-w-2xl rounded-xl border border-danger-fg bg-danger-bg px-4 py-3 text-danger-fg" role="alert">
          <p className="font-semibold">{error}</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className={`mt-3 ${btnPrimary}`}>Try again</button>
        </div>
      )}
      {data === undefined && !error && (
        <div className={`mt-4 max-w-2xl ${panel}`} aria-busy="true">
          <p className="text-muted">Loading your progress…</p>
          <div aria-hidden="true" className="mt-4 flex flex-col gap-3"><div className="h-5 w-1/2 rounded bg-idle-bg" /><div className="h-16 rounded-lg bg-idle-bg" /></div>
        </div>
      )}

      {data && (
        <ol className="relative mt-8 ml-4 flex max-w-3xl flex-col gap-6 border-l-2 border-line pl-8">
          <li className={`relative ${panel}`}>
            <span aria-hidden="true" className="absolute -left-[3.05rem] top-6 h-5 w-5 rounded-full border-4 border-bg bg-primary" />
            <h2 className={`${h2} !text-lg`}>1 · At the start</h2>
            {data.initial_evidence.length === 0 ? (
              <p className="mt-2 text-muted">No diagnostic answers yet.</p>
            ) : (
              <>
                <p className="mt-2">You answered {data.initial_evidence.length} diagnostic question{data.initial_evidence.length === 1 ? "" : "s"}: {tally(data.initial_evidence)}.</p>
                <ul className="mt-2 list-disc pl-5 text-sm">
                  {[...byConcept].map(([id, rs]) => <li key={id}><strong>{name(id)}:</strong> {tally(rs)}</li>)}
                </ul>
                <p className="mt-2 text-sm text-muted">Last answered {when(data.initial_evidence[data.initial_evidence.length - 1].recorded_at)}.</p>
              </>
            )}
          </li>

          <li className={`relative ${panel}`}>
            <span aria-hidden="true" className="absolute -left-[3.05rem] top-6 h-5 w-5 rounded-full border-4 border-bg bg-primary" />
            <h2 className={`${h2} !text-lg`}>2 · Practice{moduleConcept ? `: ${name(moduleConcept)}` : ""}</h2>
            {data.practised.length === 0 ? (
              <p className="mt-2 text-muted">Not started yet. Practice begins from your priorities.</p>
            ) : (
              <p className="mt-2">
                {data.practised.length} attempt{data.practised.length === 1 ? "" : "s"}: {tally(data.practised)}.
                {" "}{data.practised.some((r) => r.correct === true) ? "You solved it." : "You used all the hints."}
              </p>
            )}
          </li>

          <li className={`relative ${panel}`}>
            <span aria-hidden="true" className="absolute -left-[3.05rem] top-6 h-5 w-5 rounded-full border-4 border-bg bg-primary" />
            <h2 className={`${h2} !text-lg`}>3 · Your reflection</h2>
            {reflection ? (
              <>
                <blockquote className="mt-2 rounded-lg bg-idle-bg px-4 py-3 whitespace-pre-wrap break-words">{reflection.text}</blockquote>
                <p className="mt-2 text-sm text-muted">Saved {when(reflection.recorded_at)}.</p>
              </>
            ) : <p className="mt-2 text-muted">Not written yet.</p>}
          </li>

          <li className={`relative ${panel}`}>
            <span aria-hidden="true" className="absolute -left-[3.05rem] top-6 h-5 w-5 rounded-full border-4 border-bg bg-primary" />
            <h2 className={`${h2} !text-lg`}>4 · A fresh question</h2>
            {fresh ? (
              <>
                <p className="mt-2 flex items-center gap-2 font-semibold">
                  <Icon name={fresh.correct ? "check" : "alert"} size={20} />
                  {fresh.correct ? `${name(fresh.concept_id)}: Demonstrated` : `${name(fresh.concept_id)}: Needs practice`}
                </p>
                <p className="mt-1 text-sm text-muted">Answered {when(fresh.recorded_at)}, on a new question with no hints.</p>
              </>
            ) : <p className="mt-2 text-muted">Not answered yet.</p>}
          </li>

          <li className={`relative ${panel}`}>
            <span aria-hidden="true" className="absolute -left-[3.05rem] top-6 h-5 w-5 rounded-full border-4 border-bg bg-primary" />
            <h2 className={`${h2} !text-lg`}>Still to work on</h2>
            {data.priorities.length === 0 ? (
              <p className="mt-2 flex items-center gap-2 font-semibold"><Icon name="check" size={20} />Nothing right now.</p>
            ) : (
              <ol className="mt-2 list-decimal pl-5">
                {data.priorities.map((p) => <li key={p.concept_id}>{name(p.concept_id)}</li>)}
              </ol>
            )}
            <div className="mt-4 flex flex-wrap gap-3">
              <button type="button" onClick={onPriorities} className={btnPrimary}>See priorities</button>
              {moduleConcept && <button type="button" onClick={onLearn} className="inline-flex min-h-11 items-center rounded-lg px-3 font-semibold text-primary underline underline-offset-4">Back to the module</button>}
            </div>
          </li>
        </ol>
      )}
    </section>
  );
}
