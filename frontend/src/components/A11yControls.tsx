// Text-size (3 steps) and high-contrast controls. State lives in lib/prefs.
import { usePrefs, type TextSize } from "../lib/prefs";

const SIZES: { value: TextSize; label: string; name: string }[] = [
  { value: 0, label: "A", name: "Normal text size" },
  { value: 1, label: "A+", name: "Large text size" },
  { value: 2, label: "A++", name: "Extra large text size" },
];

export function A11yControls() {
  const { textSize, setTextSize, highContrast, setHighContrast } = usePrefs();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label="Text size" className="flex overflow-hidden rounded-lg border border-control">
        {SIZES.map((s) => (
          <button
            key={s.value}
            type="button"
            aria-pressed={textSize === s.value}
            aria-label={s.name}
            onClick={() => setTextSize(s.value)}
            className={`min-h-10 min-w-11 touch-manipulation px-3 text-sm font-semibold transition-colors duration-150 ${
              textSize === s.value ? "bg-primary text-primary-fg" : "bg-surface text-ink hover:bg-primary-soft"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={highContrast}
        onClick={() => setHighContrast(!highContrast)}
        className="flex min-h-10 touch-manipulation items-center gap-2 rounded-lg border border-control bg-surface px-3 text-sm font-semibold transition-colors duration-150 hover:bg-primary-soft"
      >
        <span
          aria-hidden="true"
          className={`relative inline-block h-5 w-9 rounded-full border-2 border-control transition-colors duration-150 ${highContrast ? "bg-ink" : "bg-idle-bg"}`}
        >
          <span className={`absolute top-0.5 h-3 w-3 rounded-full transition-[left] duration-150 ${highContrast ? "left-[18px] bg-surface" : "left-0.5 bg-muted"}`} />
        </span>
        High contrast<span className="sr-only">: {highContrast ? "on" : "off"}</span>
      </button>
    </div>
  );
}
