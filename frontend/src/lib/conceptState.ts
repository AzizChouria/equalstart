// Concept learning state → label + style. Colour is never the only signal: the label is always shown.
import type { ConceptProgress, GapFinding } from "../api/course-types";

export const GAP_TITLE: Record<GapFinding["gap_type"], string> = {
  terminology: "Terminology or notation gap",
  concept: "Concept gap",
  mixed: "Both wording and concept gaps",
  uncertain: "Not enough evidence to say yet",
};

export type ConceptStateName = ConceptProgress["state"];

export const STATE_LABEL: Record<ConceptStateName, string> = {
  not_assessed: "Not assessed",
  demonstrated: "Demonstrated",
  needs_practice: "Needs practice",
};

export const STATE_CLASS: Record<ConceptStateName, string> = {
  not_assessed: "border-idle-line bg-idle-bg text-idle-fg",
  demonstrated: "border-ok-line bg-ok-bg text-ok-fg",
  needs_practice: "border-warn-line bg-warn-bg text-warn-fg",
};

import type { IconName } from "../components/Icon";

export const STATE_ICON: Record<ConceptStateName, IconName> = {
  not_assessed: "circle",
  demonstrated: "check",
  needs_practice: "alert",
};
