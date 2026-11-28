// Journey step bar. Reachable steps are buttons; the rest are visibly disabled.
import { STEPS, type StepId } from "../lib/steps";

interface Props {
  current: StepId;
  reachable: (id: StepId) => boolean;
  onGo: (id: StepId) => void;
}

export function StepBar({ current, reachable, onGo }: Props) {
  return (
    <nav aria-label="Progress through the journey">
      <ol className="flex flex-wrap gap-2">
        {STEPS.map((s, i) => {
          const isCurrent = s.id === current;
          const ok = reachable(s.id);
          return (
            <li key={s.id}>
              <button
                type="button"
                disabled={!ok}
                aria-current={isCurrent ? "step" : undefined}
                onClick={() => onGo(s.id)}
                className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60 ${
                  isCurrent
                    ? "border-primary bg-primary text-primary-fg"
                    : "border-line bg-surface text-ink enabled:hover:bg-primary-soft"
                }`}
              >
                <span aria-hidden="true" className="font-bold">{i + 1}</span>
                <span>{s.label}</span>
                {!s.built && <span className="text-xs opacity-80">(soon)</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
