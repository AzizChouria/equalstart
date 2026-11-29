import { useEffect, useState } from "react";
import type { Differential } from "../api/differential";

const STEP_MS = 900;
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** During a check, the latest one. Once the statuses are there, the one that decides the diagnosis. */
export const mainEntry = (entries: Differential[]): Differential | undefined =>
  entries.find((e) => e.contrast)
  ?? entries.find((e) => e.hypotheses.some((h) => h.status === "likely" && h.id !== "insufficient"))
  ?? entries[entries.length - 1];

/**
 * How many rows of the main differential are revealed, and whether what follows them may show.
 * Statuses that arrive while the page is open come one by one. After a reload, and with reduced motion, all are there at once.
 */
export function useReveal(entries: Differential[]): { shown: number; done: boolean } {
  const main = mainEntry(entries);
  const hidden = !main?.hypotheses.some((h) => h.status);
  const steps = (main?.hypotheses.length ?? 0) + 1;  // the last step is what comes after the rows
  const [shown, setShown] = useState(hidden ? 0 : steps);
  useEffect(() => {
    if (hidden) { setShown(0); return; }
    if (shown >= steps) return;
    const timer = window.setTimeout(() => setShown((n) => n + 1), STEP_MS);
    return () => window.clearTimeout(timer);
  }, [hidden, shown, steps]);
  const now = hidden ? 0 : reduced() ? steps : shown;
  return { shown: now, done: !hidden && now >= steps };
}
