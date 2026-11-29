// "New student" in the header: asks inline (no browser dialog) before starting over.
// The button only ever opens the question, so a double click cannot confirm it, and Cancel gets the focus.
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

const button = "min-h-10 touch-manipulation rounded-xl border-2 px-3 text-sm font-bold transition-colors duration-150";

export function NewStudent({ onConfirm }: { onConfirm: () => void }) {
  const uid = useId();
  const [asking, setAsking] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (asking) cancel.current?.focus(); }, [asking]);

  const close = () => { setAsking(false); trigger.current?.focus(); };
  const onKeyDown = (e: KeyboardEvent) => { if (asking && e.key === "Escape") { e.preventDefault(); close(); } };

  return (
    <div className="relative" onKeyDown={onKeyDown}>
      <button ref={trigger} type="button" aria-expanded={asking} aria-controls={asking ? `${uid}-ask` : undefined}
        onClick={() => setAsking(true)} className={`${button} border-band-line text-band-fg hover:bg-band-fg/15`}>
        New student
      </button>
      {asking && (
        // On the band's own colours, so the header's white focus ring stays visible. It floats: the page does not move.
        <div id={`${uid}-ask`} role="group" aria-labelledby={`${uid}-q`}
          className="absolute left-0 top-full z-40 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl border-2 border-band-fg bg-band p-3 text-band-fg sm:left-auto sm:right-0">
          <p id={`${uid}-q`} className="font-semibold">Start over with a new student?</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={onConfirm} className={`${button} border-band-fg bg-band-fg text-band`}>Start over</button>
            <button ref={cancel} type="button" onClick={close} className={`${button} border-band-fg text-band-fg hover:bg-band-fg/15`}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
