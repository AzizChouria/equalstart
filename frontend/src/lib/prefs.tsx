// Shared aria-live announcer for navigation and asynchronous actions.
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

interface PrefsCtx {
  /** Announce a message to screen readers. Use "assertive" for errors. */
  announce: (message: string, politeness?: "polite" | "assertive") => void;
}

const Ctx = createContext<PrefsCtx | null>(null);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [polite, setPolite] = useState("");
  const [assertive, setAssertive] = useState("");

  const announce = useCallback((message: string, politeness: "polite" | "assertive" = "polite") => {
    // Clear first so repeating the same text is re-announced.
    const set = politeness === "assertive" ? setAssertive : setPolite;
    set("");
    window.setTimeout(() => set(message), 50);
  }, []);

  const value = useMemo(
    () => ({ announce }),
    [announce],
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
