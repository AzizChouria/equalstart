// Progress combines the saved activities with the same concept states as Priorities.
import { useEffect, useId, useState } from "react";
import { getPriorities, getProgress, usingFixtures } from "../api/client";
import type { CourseConcept, ModuleResponse, PrioritiesResponse, ProgressResponse } from "../api/course-types";
import type { PackEdge } from "../api/types";
import { ConceptGraph } from "../components/ConceptGraph";
import { Icon } from "../components/Icon";
import { GAP_TITLE, STATE_CLASS, STATE_LABEL } from "../lib/conceptState";
import { describeError } from "../lib/errors";
import { usePrefs } from "../lib/prefs";
import { btnPrimary, btnSecondary, h1, h2, panel } from "../lib/ui";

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
  edges: PackEdge[];
  module: ModuleResponse | null;
  onPriorities: () => void;
  onLearn: () => void;
  onNewRun: () => void;
}

export function Progress({ studentId, concepts, edges, module, onPriorities, onLearn, onNewRun }: Props) {
  const uid = useId();
  const { announce } = usePrefs();
  const [snapshot, setSnapshot] = useState<{ data: ProgressResponse; graph: PrioritiesResponse["graph"] }>();
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const name = (id: string) => concepts.find((c) => c.id === id)?.label.en ?? id;

  useEffect(() => {
    let live = true;
    setError(null); setSnapshot(undefined);
    Promise.all([getProgress(studentId), getPriorities(studentId)])
      .then(([data, { graph }]) => { if (live) setSnapshot({ data, graph }); })
      .catch((e) => { if (live) { const m = describeError(e); setError(m); announce(m, "assertive"); } });
    return () => { live = false; };
  }, [studentId, attempt, announce]);

  const data = snapshot?.data;
  const reflection = data?.reflections[0];
  const fresh = data?.reassessment.filter((r) => r.correct !== null).at(-1);
  const moduleConcept = module?.concept_id;
  const byConcept = new Map<string, { correct: boolean | null }[]>();
  data?.initial_evidence.forEach((r) => byConcept.set(r.concept_id, [...(byConcept.get(r.concept_id) ?? []), r]));
  const states = Object.fromEntries(snapshot?.graph.nodes.map(({ concept_id, state }) => [concept_id, state]) ?? []);
  const evidence = concepts.map((concept) => {
    const diagnostic = byConcept.get(concept.id) ?? [];
    const practice = data?.practised.filter((r) => r.concept_id === concept.id) ?? [];
    const reassessment = data?.reassessment.filter((r) => r.concept_id === concept.id) ?? [];
    const graded = reassessment.filter((r) => r.correct !== null).at(-1);
    const savedReflection = data?.reflections.some((r) => r.concept_id === concept.id);
    const milestone = graded ? (graded.correct ? "Fresh question passed" : "Fresh question missed")
      : reassessment.length ? "Fresh question still open"
      : savedReflection ? "Reflection saved"
      : practice.length ? "Practice recorded"
      : concept.id === moduleConcept ? "Module opened"
      : diagnostic.length ? "Diagnostic recorded"
      : "No activity yet";
    return { concept, diagnostic, practice, reassessment, milestone, state: states[concept.id] ?? "not_assessed" as const };
  });

  return (
    <section aria-labelledby={`${uid}-h`}>
      <h1 id={`${uid}-h`} className={h1}>Your progress</h1>
      <p className="mt-2 max-w-prose text-muted">Everything here is what you actually answered and wrote, saved with the time you did it.</p>
      <button type="button" onClick={onNewRun} className={`mt-3 ${btnSecondary}`}>Try another learner</button>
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
        <>
        <section aria-labelledby={`${uid}-map`} className="mt-6">
          <h2 id={`${uid}-map`} className={h2}>Your learning graph</h2>
          <p className="mb-3 mt-1 max-w-prose text-sm text-muted">
            Each node shows the current assessment and the latest saved activity. Practice and reflection show what you have worked on.
            The fresh question updates the assessment for that concept. Arrows show which concepts build on others.
          </p>
          <ConceptGraph concepts={concepts} edges={edges} states={states}
            milestones={Object.fromEntries(evidence.map(({ concept, milestone }) => [concept.id, milestone]))} />
          {!!data.initial_findings?.length && (
            <section aria-labelledby={`${uid}-findings`} className={`mt-3 ${panel}`}>
              <h3 id={`${uid}-findings`} className="text-lg font-semibold">What the diagnostic found</h3>
              {data.initial_findings.map((finding) => (
                <div key={finding.concept_id} className="mt-3">
                  <h4 className="font-semibold">{name(finding.concept_id)} · {GAP_TITLE[finding.gap_type]}</h4>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
                    {finding.evidence.map((item) => <li key={item.response_id}>{item.observation}</li>)}
                  </ul>
                  {fresh?.concept_id === finding.concept_id && (
                    <p className="mt-3 border-t border-line pt-3 text-sm">
                      {fresh.correct
                        ? "You demonstrated this concept on a fresh question without hints."
                        : "Your fresh answer shows this concept still needs practice."}
                    </p>
                  )}
                </div>
              ))}
            </section>
          )}
          <details className="mt-3 rounded-lg border border-line bg-surface p-3">
            <summary className="cursor-pointer font-semibold">Evidence by concept</summary>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {evidence.map(({ concept, diagnostic, practice, reassessment, milestone, state }) => (
                <li key={concept.id} className="rounded-lg border border-line p-3">
                  <h3 className="font-semibold">{concept.label.en}</h3>
                  <p className="mt-1 text-sm"><span className={`rounded border px-1.5 py-0.5 font-semibold ${STATE_CLASS[state]}`}>{STATE_LABEL[state]}</span> · {milestone}</p>
                  {diagnostic.length > 0 && <p className="mt-2 text-sm">Diagnostic · {tally(diagnostic)}</p>}
                  {practice.length > 0 && <p className="text-sm">Practice · {tally(practice)}</p>}
                  {reassessment.length > 0 && <p className="text-sm">Fresh question · {tally(reassessment)}</p>}
                </li>
              ))}
            </ul>
          </details>
        </section>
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
                {" "}{data.practised.some((r) => r.correct === true) ? "You solved it." : module?.phase === "practice" ? "Practice is still open." : "Practice finished."}
                {module?.hints_used != null && ` Hints used: ${module.hints_used} of 3.`}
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
            ) : <p className="mt-2 text-muted">{data.reassessment.length ? "Your answer could not be evaluated. The question is still open." : "Not answered yet."}</p>}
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
        </>
      )}
    </section>
  );
}
