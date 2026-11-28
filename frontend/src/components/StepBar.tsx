// Journey stepper. Past steps show a check, the current step is filled, locked steps are muted.
// State is always in text too: aria-current for the current step, "locked" for steps that aren't open yet.
// Locked steps use aria-disabled so keyboard users can still reach them and hear why.
import { STEPS, type StepId } from "../lib/steps";
import { Icon } from "./Icon";

interface Props {
  current: StepId;
  reachable: (id: StepId) => boolean;
  onGo: (id: StepId) => void;
  learningDone: boolean;
}

export function StepBar({ current, reachable, onGo, learningDone }: Props) {
  const currentIndex = STEPS.findIndex((s) => s.id === current);
  return (
    <nav aria-label="Progress through the journey">
      {/* Small screens: circles only, with the current step spelled out underneath. */}
      <p aria-hidden="true" className="order-last mt-1 text-sm font-medium sm:hidden">
        Step {currentIndex + 1} of {STEPS.length}: {STEPS[currentIndex].label}
      </p>
      <ol className="flex flex-wrap items-center">
        {STEPS.map((s, i) => {
          const isCurrent = s.id === current;
          const ok = reachable(s.id);
          const done = ok && i < currentIndex && (s.id !== "learn" || learningDone);
          const circle = isCurrent
            ? "border-primary bg-primary text-primary-fg"
            : done
              ? "border-primary bg-primary-soft text-primary"
              : ok
                ? "border-control bg-surface text-ink"
                : "border-control bg-idle-bg text-muted";
          return (
            <li key={s.id} className="flex items-center">
              <button
                type="button"
                aria-disabled={!ok || undefined}
                aria-current={isCurrent ? "step" : undefined}
                onClick={() => ok && onGo(s.id)}
                className="group flex min-h-11 min-w-11 touch-manipulation items-center justify-center gap-2 rounded-full text-sm font-medium sm:justify-start sm:pr-2 transition-colors duration-150 aria-disabled:cursor-not-allowed not-aria-disabled:hover:bg-primary-soft"
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold transition-colors duration-150 ${circle}`}
                >
                  {done ? <Icon name="check" size={16} /> : <span aria-hidden="true">{i + 1}</span>}
                </span>
                {/* Labels: always for the current step; for the others from the sm breakpoint up (still read by screen readers). */}
                <span className={`${isCurrent ? "font-semibold text-ink" : ok ? "text-ink" : "text-muted"} sr-only sm:not-sr-only`}>
                  {s.label}
                </span>
                {!s.built && <span className="sr-only sm:not-sr-only text-xs text-muted">(soon)</span>}
                {done && <span className="sr-only"> (done)</span>}
                {!ok && <span className="sr-only"> — locked until the earlier steps are done</span>}
              </button>
              {i < STEPS.length - 1 && <span aria-hidden="true" className={`mx-0 hidden h-px w-4 shrink-0 sm:mx-1 sm:block ${i < currentIndex ? "bg-primary" : "bg-line"}`} />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
