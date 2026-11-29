// Text-size (3 steps) and high-contrast controls, styled for the studio band. State lives in lib/prefs.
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
      <div role="group" aria-label="Text size" className="flex overflow-hidden rounded-xl border-2 border-band-line">
        {SIZES.map((s) => (
          <button
            key={s.value}
            type="button"
            aria-pressed={textSize === s.value}
            aria-label={s.name}
            onClick={() => setTextSize(s.value)}
            className={`min-h-10 min-w-11 touch-manipulation px-3 text-sm font-bold transition-colors duration-150 ${
              textSize === s.value ? "bg-band-fg text-band" : "text-band-fg hover:bg-band-fg/15"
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
        className="flex min-h-10 touch-manipulation items-center gap-2 rounded-xl border-2 border-band-line px-3 text-sm font-bold text-band-fg transition-colors duration-150 hover:bg-band-fg/15"
      >
        <span aria-hidden="true" className={`relative inline-block h-5 w-9 rounded-full border-2 border-band-muted transition-colors duration-150 ${highContrast ? "bg-band-fg" : ""}`}>
          <span className={`absolute top-0.5 h-3 w-3 rounded-full transition-[left] duration-150 ${highContrast ? "left-[18px] bg-band" : "left-0.5 bg-band-muted"}`} />
        </span>
        High contrast<span className="sr-only">: {highContrast ? "on" : "off"}</span>
      </button>
    </div>
  );
}
