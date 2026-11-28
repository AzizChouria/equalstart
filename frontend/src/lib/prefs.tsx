// Accessibility preferences (text size, high contrast) + aria-live announcer.
// Prefs are applied as attributes on <html> (see index.css) and persisted in localStorage.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { loadJson, saveJson } from "./storage";

export type TextSize = 0 | 1 | 2;
const KEY = "equalstart.a11y.v1";

interface Stored { textSize: TextSize; highContrast: boolean }

interface PrefsCtx {
  textSize: TextSize;
  setTextSize: (s: TextSize) => void;
  highContrast: boolean;
  setHighContrast: (v: boolean) => void;
  /** Announce a message to screen readers. Use "assertive" for errors. */
  announce: (message: string, politeness?: "polite" | "assertive") => void;
}

const Ctx = createContext<PrefsCtx | null>(null);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const initial = loadJson<Partial<Stored>>(KEY, {});
  const [textSize, setTextSize] = useState<TextSize>(
    initial.textSize === 1 || initial.textSize === 2 ? initial.textSize : 0,
  );
  const [highContrast, setHighContrast] = useState(initial.highContrast === true);
  const [polite, setPolite] = useState("");
  const [assertive, setAssertive] = useState("");

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.text = String(textSize);
    if (highContrast) root.dataset.contrast = "high";
    else delete root.dataset.contrast;
    saveJson(KEY, { textSize, highContrast } satisfies Stored);
  }, [textSize, highContrast]);

  const announce = useCallback((message: string, politeness: "polite" | "assertive" = "polite") => {
    // Clear first so repeating the same text is re-announced.
    const set = politeness === "assertive" ? setAssertive : setPolite;
    set("");
    window.setTimeout(() => set(message), 50);
  }, []);

  const value = useMemo(
    () => ({ textSize, setTextSize, highContrast, setHighContrast, announce }),
    [textSize, highContrast, announce],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">{polite}</div>
      <div className="sr-only" role="alert" aria-live="assertive" aria-atomic="true">{assertive}</div>
    </Ctx.Provider>
  );
}

export function usePrefs(): PrefsCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("usePrefs must be used inside <PrefsProvider>");
  return v;
}
