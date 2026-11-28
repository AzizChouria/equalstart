// Step 5: what to work on first. Concepts that need practice, in dependency order (prerequisites first),
// each with why, and which already-demonstrated prerequisites it builds on. Plus every concept's state at a glance.
import { useEffect, useId, useRef, useState } from "react";
import { createModule, getPriorities, usingFixtures } from "../api/client";
import type { CourseConcept, ModuleResponse, PrioritiesResponse } from "../api/course-types";
import type { PackEdge } from "../api/types";
import { ConceptGraph } from "../components/ConceptGraph";
import { Icon } from "../components/Icon";
import { Markdown } from "../components/Markdown";
import { describeError } from "../lib/errors";
import type { ConceptStateName } from "../lib/conceptState";
import { usePrefs } from "../lib/prefs";
import { btnPrimary, h1, h2, panel } from "../lib/ui";

interface Props {
  studentId: string;
  concepts: CourseConcept[];
  edges: PackEdge[];
  /** The student's existing module (so the button continues it instead of creating another). */
  module: ModuleResponse | null;
  /** A module was created (or already existed): hand it up and go to Learn. */
  onModule: (m: ModuleResponse) => void;
  /** No priorities: nothing to start. */
  onContinue: () => void;
}

export function Priorities({ studentId, concepts, edges, module, onModule, onContinue }: Props) {
  const uid = useId();
  const { announce } = usePrefs();
  const [data, setData] = useState<PrioritiesResponse | null | undefined>(undefined); // undefined = loading
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const startRequest = useRef<{ concept: string; id: string } | null>(null);
  const label = new Map(concepts.map((c) => [c.id, c]));

  useEffect(() => {
    let live = true;
    setError(null); setData(undefined);
    getPriorities(studentId)
      .then((d) => live && setData(d))
      .catch((e) => { if (live) { const m = describeError(e); setError(m); announce(m, "assertive"); } });
    return () => { live = false; };
  }, [studentId, attempt, announce]);

  const states: Record<string, ConceptStateName> = Object.fromEntries((data?.graph.nodes ?? []).map((n) => [n.concept_id, n.state]));
  const name = (id: string) => label.get(id)?.label.en ?? id;
  const german = (id: string) => label.get(id)?.label.de;

  /** The one place a module is created: an explicit click on the first priority. */
  async function startLearning(conceptId: string) {
    if (starting) return;
    if (module) return onContinue(); // already has one: continue it
    setStarting(true); setStartError(null);
    // Same submission_id when retrying the same concept after an error.
    if (startRequest.current?.concept !== conceptId) startRequest.current = { concept: conceptId, id: crypto.randomUUID() };
    try {
      onModule(await createModule(studentId, { submission_id: startRequest.current.id, concept_id: conceptId }));
    } catch (e) {
      const m = describeError(e);
      setStartError(m); announce(m, "assertive");
      setStarting(false);
    }
  }

  return (
    <section aria-labelledby={`${uid}-h`}>
      <h1 id={`${uid}-h`} className={h1}>What to work on first</h1>
      <p className="mt-2 max-w-prose text-muted">
        Ordered so that what other topics build on comes first. This is based only on the answers you gave.
      </p>
      {usingFixtures && (
        <p className="mt-3 max-w-3xl rounded-lg border-2 border-warn-line bg-warn-bg px-3 py-2 text-sm font-semibold text-warn-fg" role="note">
          Demo fixture — priorities computed from canned questions, not a real assessment.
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
          <p className="text-muted">Working out your priorities…</p>
          <div aria-hidden="true" className="mt-4 flex flex-col gap-3">
            <div className="h-5 w-1/2 rounded bg-idle-bg" />
            <div className="h-16 rounded-lg bg-idle-bg" />
          </div>
        </div>
      )}

      {data && (
        <>
          {data.priorities.length === 0 ? (
            <div className={`mt-6 max-w-2xl ${panel}`}>
              <p className="flex items-center gap-2 font-semibold"><Icon name="check" size={20} />Nothing needs practice right now.</p>
              <p className="mt-2 text-muted">Your answers didn't show a gap. Concepts you weren't asked about stay "Not assessed" below.</p>
            </div>
          ) : (
            <ol className="mt-6 flex max-w-3xl flex-col gap-4">
              {data.priorities.map((p) => (
                <li key={p.concept_id} className={panel}>
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-fg">
                      <span className="sr-only">Priority </span>{p.order}
                    </span>
                    <h2 className={`${h2} !text-lg`}>{name(p.concept_id)}</h2>
                    {german(p.concept_id) && <span className="text-sm text-muted" lang="de">{german(p.concept_id)}</span>}
                    <span className="ml-auto inline-flex items-center gap-1 rounded-full border border-warn-line bg-warn-bg px-2 py-0.5 text-xs font-semibold text-warn-fg">
                      <Icon name="alert" size={14} />Needs practice
                    </span>
                  </div>
                  <div className="mt-3"><Markdown text={p.why_md} /></div>
                  {p.builds_on.length > 0 && (
                    <p className="mt-3 text-sm">
                      <strong>Builds on what you showed you know:</strong> {p.builds_on.map(name).join(", ")}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          )}

          <h2 className={`mt-10 ${h2}`}>Where each concept stands</h2>
          <p className="mt-1 text-sm text-muted">Arrows point from a prerequisite to the concept that builds on it.</p>
          <div className="mt-3">
            <ConceptGraph concepts={concepts} edges={edges} states={states} />
          </div>

          <div className="mt-8">
            <button
              type="button"
              disabled={starting}
              onClick={() => (data.priorities.length > 0 ? startLearning(data.priorities[0].concept_id) : onContinue())}
              className={btnPrimary}
            >
              {starting ? "Starting…" : module ? "Continue learning" : data.priorities.length > 0 ? `Start with ${name(data.priorities[0].concept_id)}` : "Continue"}
            </button>
            {startError && <p className="mt-3 max-w-2xl rounded-lg border border-danger-fg bg-danger-bg px-3 py-2 font-semibold text-danger-fg" role="alert">{startError}</p>}
          </div>
        </>
      )}
    </section>
  );
}
