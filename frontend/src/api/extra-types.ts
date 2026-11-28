// UI-only type extensions that are NOT in the shared contract (course-types.ts).
import type { Term } from "./types";

/** Term with an optional French form. The shared `Term` has only de/en, but demo path A needs
 *  "Zuweisung / assignment / affectation". TODO(Hamza): add `fr?` to the course terms in schemas.py + course-types.ts. */
export type TermFr = Term & { fr?: string | null };
