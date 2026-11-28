// Journey track on the studio band. Past steps show a check, the current step is a solid white station,
// locked steps are dim. State is always in text too: aria-current for the current step, "(done)" and
// "locked" for screen readers. Locked steps use aria-disabled so keyboard users can reach them and hear why.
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
      {/* Small screens: stations only, with the current step spelled out above. */}
      <p aria-hidden="true" className="mb-3 font-semibold text-band-fg sm:hidden">
        Step {currentIndex + 1} of {STEPS.length}: {STEPS[currentIndex].label}
      </p>
      <ol className="flex items-start">
        {STEPS.map((s, i) => {
          const isCurrent = s.id === current;
          const ok = reachable(s.id);
          const done = ok && i < currentIndex && (s.id !== "learn" || learningDone);
          const station = isCurrent
            ? "border-band-fg bg-band-fg text-band"
            : done
              ? "border-primary bg-primary text-primary-fg"
              : ok
                ? "border-band-muted text-band-fg"
                : "border-band-line text-band-muted";
          return (
            <li key={s.id} className="flex flex-1 items-start last:flex-none">
              <button
                type="button"
                aria-disabled={!ok || undefined}
                aria-current={isCurrent ? "step" : undefined}
                onClick={() => ok && onGo(s.id)}
                className="group flex min-w-[40px] touch-manipulation flex-col items-center gap-2 rounded-xl px-0 py-1 aria-disabled:cursor-not-allowed sm:min-w-[44px] sm:px-1"
              >
                <span
                  className={`flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold transition-colors duration-150 not-group-aria-disabled:group-hover:border-band-fg ${station}`}
                >
                  {done ? <Icon name="check" size={18} /> : <span aria-hidden="true">{i + 1}</span>}
                </span>
                <span className={`sr-only text-sm sm:not-sr-only ${isCurrent ? "font-bold text-band-fg" : ok ? "font-medium text-band-fg" : "text-band-muted"}`}>
                  {s.label}
                </span>
                {done && <span className="sr-only"> (done)</span>}
                {!ok && <span className="sr-only"> — locked until the earlier steps are done</span>}
              </button>
              {i < STEPS.length - 1 && (
                <span aria-hidden="true" className={`mt-[22px] h-0.5 min-w-0 flex-1 rounded-full ${i < currentIndex ? "bg-primary" : "bg-band-line"}`} />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
