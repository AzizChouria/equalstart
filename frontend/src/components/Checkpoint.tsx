// "Checkpoint reached": shown once, when a prerequisite BECOMES demonstrated while the student is here. Not on a reload,
// where it already was. It is part of the board column, so it can never cover the chat. For a few seconds it stays at the
// top of that column while the page is scrolled, so it is not missed. The confetti is only decoration inside this card,
// and it is left out with reduced motion.
import { useEffect, useRef, useState } from "react";
import type { GraphPayload } from "../api/ana-extensions";
import { useT } from "../lib/i18n";
import { Icon } from "./Icon";

const STAY_VISIBLE_MS = 8000;

export function Checkpoint({ nodes }: { nodes: GraphPayload["nodes"] }) {
  const t = useT();
  const passed = nodes.filter((n) => n.state === "demonstrated" && n.history);  // `history`: it was a gap before the lesson
  const key = passed.map((n) => n.id).join(",");
  const known = useRef<Set<string> | null>(null);
  const latest = useRef(passed);
  latest.current = passed;
  const [reached, setReached] = useState<string | null>(null);
  const [staying, setStaying] = useState(false);

  useEffect(() => {
    const before = known.current;
    known.current = new Set([...(before ?? []), ...latest.current.map((n) => n.id)]);
    if (!before) return;  // what was demonstrated when the board opened is not news
    const fresh = latest.current.filter((n) => !before.has(n.id));
    if (fresh.length) setReached(fresh.map((n) => n.label).join(", "));
  }, [key]);

  useEffect(() => {
    if (!reached) return;
    setStaying(true);
    const timer = window.setTimeout(() => setStaying(false), STAY_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [reached]);

  return (
    // Always in the page, so that screen readers announce the text when it appears. While empty, it takes no space.
    <div role="status" className={!reached ? "-mt-8" : staying ? "sticky top-4 z-10" : ""}>
      {reached && (
        <div className="checkpoint" data-testid="checkpoint">
          <span className="arena-burst" aria-hidden="true"><span /><span /><span /><span /><span /><span /></span>
          <span className="checkpoint-mark"><Icon name="check" size={20} /></span>
          <p><strong className="block font-display text-lg">{t("checkpoint", { name: reached })}</strong>{t("checkpoint_note")}</p>
        </div>
      )}
    </div>
  );
}
