// One prerequisite as a SkillMap station card: subject, why it matters, its state (always as text + icon), and optional actions.
// Used by the classic readiness plan (screens/Mentor.tsx) and by Ana's student file board.
import type { ReactNode } from "react";
import { STATE_ICON, type ConceptStateName } from "../lib/conceptState";
import { Icon } from "./Icon";

interface Props {
  subject: string;
  reason: string;
  /** State label, e.g. "Needs practice". Shown as text, never colour alone. */
  status?: string;
  /** State token for the station marker icon and colour accent. */
  state?: ConceptStateName;
  note?: string;
  children?: ReactNode;
}

export function PrerequisiteCard({ subject, reason, status, state = "not_assessed", note, children }: Props) {
  return (
    <li className="skill-stop skill-card" data-state={state}>
      <div className="flex items-start gap-3">
        <span className="skill-stop-marker mt-0.5">
          <Icon name={STATE_ICON[state]} size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-lg font-bold leading-snug">{subject}</h3>
          {status && <p className="skill-stop-status mt-0.5 font-semibold">{status}</p>}
          {note && <p className="skill-stop-note mt-0.5">{note}</p>}
        </div>
      </div>
      <p className="skill-stop-reason mt-2.5 text-sm">{reason}</p>
      {/* Actions and sources keep the light colours they are designed for. */}
      {children && <div className="mt-3 rounded-lg bg-surface p-3 text-ink">{children}</div>}
    </li>
  );
}
