// One prerequisite as a card: subject, why it matters, its state (always as text), and optional actions.
// Used by the classic readiness plan (screens/Mentor.tsx) and by Ana's student file board.
import type { ReactNode } from "react";
import { panel } from "../lib/ui";

interface Props {
  subject: string;
  reason: string;
  /** State label, e.g. "Needs practice". Shown as text, never colour alone. */
  status?: string;
  note?: string;
  children?: ReactNode;
}

export function PrerequisiteCard({ subject, reason, status, note, children }: Props) {
  return (
    <li className={panel}>
      <h3 className="font-display text-lg font-bold">{subject}</h3>
      <p className="my-3 text-muted">{reason}</p>
      {status && <p className="mb-1 font-semibold">{status}</p>}
      {note && <p className="mb-3 text-sm">{note}</p>}
      {children}
    </li>
  );
}
