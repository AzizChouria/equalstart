import type { MentorRun } from "../api/course-types";
import { STATE_ICON, STATE_LABEL } from "../lib/conceptState";
import { Icon } from "./Icon";
import "./skill-map.css";

interface Props {
  run: MentorRun;
  selected: number;
  compact: boolean;
  busy: boolean;
  onSelect: (index: number) => void;
}

export function SkillMap({ run, selected, compact, busy, onSelect }: Props) {
  const total = run.prerequisites.length;
  const completed = Object.values(run.progress).filter((entry) => entry.complete).length;
  const demonstrated = Object.values(run.progress).filter((entry) => entry.state === "demonstrated").length;

  return (
    <section aria-labelledby="skill-map-title" className={`skill-map ${compact ? "" : "skill-map-wide"}`}>
      <div className="relative">
        <h2 id="skill-map-title" tabIndex={-1} className="editorial-title text-3xl sm:text-4xl">Your skill map</h2>
        <p className="mt-2 text-sm text-band-muted" role="status">
          {completed} of {total} checks complete <span aria-hidden="true">·</span> {demonstrated} {demonstrated === 1 ? "skill" : "skills"} demonstrated
        </p>
        <div aria-hidden="true" className="skill-map-meter">
          {run.prerequisites.map(({ subject }, index) => (
            <span key={subject} data-complete={run.progress[index].complete} data-state={run.progress[index].state} />
          ))}
        </div>
        <p className="mt-4 text-sm text-band-muted">Choose a skill to explore or check.</p>
        <ol className="skill-route">
          {run.prerequisites.map(({ subject }, index) => {
            const progress = run.progress[index];
            const state = progress.state;
            const status = state !== "not_assessed" ? STATE_LABEL[state]
              : progress.has_check ? "Check in progress" : "Ready to check";
            return (
              <li key={subject}>
                <button type="button" className="skill-stop" data-state={state} aria-pressed={selected === index}
                  disabled={busy} onClick={() => onSelect(index)}>
                  <span key={state} className="skill-stop-marker"><Icon name={STATE_ICON[state]} size={17} /></span>
                  <span className="min-w-0">
                    <span className="block break-words font-bold">{subject}</span>
                    <span className="skill-stop-status">{status}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <p className="skill-destination"><span>Course goal</span> <strong>{run.subject}</strong></p>
      </div>
    </section>
  );
}
