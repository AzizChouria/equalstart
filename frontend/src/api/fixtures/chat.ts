// FIXTURE — not real analysis
// Recorded Ana conversations (real runs, captured from the UI), replayed in order. Used only with VITE_FIXTURES=1.
//   Path A: a terminology gap (Pascal → Java).   Path B: a concept gap.   Pick with ?fixture=b (default: a).
// Apart from opening a new session, it ignores what the student sends: each POST /chat returns the next recorded turn.
import { ApiError } from "../client";
import type { AnaSessionView } from "../ana-extensions";
import type { AnaRequest, AnaResponse } from "../types";
import pathA from "./chat_path_a.json";
import pathB from "./chat_path_b.json";

// Read once at load: the chat later rewrites the query string (?s=…).
const recording = new URLSearchParams(window.location.search).get("fixture") === "b" ? pathB : pathA;
const recordedTurns = recording.turns as unknown as AnaResponse[];
const asksProgramming = (turn: AnaResponse) => turn.ui_actions.some((action) =>
  action.type === "show_chips" && action.payload.chips.some((chip) => chip.chip === "prior_languages"));
const turns = recordedTurns.flatMap((turn, i) => {
  if (asksProgramming(turn)) return [];
  if (turn.stage === "intake_goal") return [{ ...turn, ui_actions: [] }];
  const previous = recordedTurns[i - 1];
  if (previous && asksProgramming(previous)) {
    return [{ ...turn, messages: [...previous.messages.filter((m) => m.role === "user"), ...turn.messages.filter((m) => m.role === "ana")] }];
  }
  return [turn];
});
let next = 0;
let shown: AnaResponse[] = [];

export async function fixtureChatPost(body: AnaRequest): Promise<AnaResponse> {
  if (!body.session_id) { next = 0; shown = []; }  // a new session (e.g. "New student") starts the recording again
  await new Promise((r) => setTimeout(r, 500));
  if (next >= turns.length) throw new ApiError(409, { error: "invalid_phase", message: "The recorded demo conversation has ended." });
  const turn = turns[next++];
  shown = [...shown, turn];
  return turn;
}

/** A reload replays what was shown so far (history, stage, pending actions); the board is rebuilt from it by the client. */
export async function fixtureChatGet(sessionId: string): Promise<AnaSessionView> {
  const last = shown[shown.length - 1];
  if (!last) throw new ApiError(404, { error: "not_found", message: "No fixture conversation yet" });
  return {
    ...last, session_id: sessionId, messages: shown.flatMap((t) => t.messages),
    board: { goal: null, prerequisites: [], graph: null, finding: null, roadmap: null, module_id: null, question: null },
  };
}
