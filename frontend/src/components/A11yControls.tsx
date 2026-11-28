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
    <div className="flex flex-wrap items-center gap-3">
      <div role="group" aria-label="Text size" className="flex overflow-hidden rounded-md border border-line">
        {SIZES.map((s) => (
          <button
            key={s.value}
            type="button"
            aria-pressed={textSize === s.value}
            aria-label={s.name}
            onClick={() => setTextSize(s.value)}
            className={`min-w-11 px-3 py-1.5 text-sm font-semibold ${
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
        className="flex items-center gap-2 rounded-md border border-line bg-surface px-3 py-1.5 text-sm font-semibold hover:bg-primary-soft"
      >
        <span aria-hidden="true" className={`inline-block h-4 w-4 rounded-full border-2 border-line ${highContrast ? "bg-ink" : "bg-surface"}`} />
        High contrast: {highContrast ? "on" : "off"}
      </button>
    </div>
  );
}
