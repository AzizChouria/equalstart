// FIXTURE — not real analysis
// A recorded Ana conversation (Path A, French Pascal → Java), replayed in order. Used only with VITE_FIXTURES=1.
// It ignores what the student sends: each POST /chat returns the next recorded turn.
import { ApiError } from "../client";
import type { AnaRequest, AnaResponse } from "../ana";
import recorded from "./chat_path_a.json";

const turns = recorded.turns as unknown as AnaResponse[];
let next = 0;
let shown: AnaResponse[] = [];

export async function fixtureChatPost(_body: AnaRequest): Promise<AnaResponse> {
  await new Promise((r) => setTimeout(r, 700));
  if (next >= turns.length) throw new ApiError(409, { error: "invalid_phase", message: "The recorded demo conversation has ended." });
  const turn = turns[next++];
  shown = [...shown, turn];
  return turn;
}

export async function fixtureChatGet(sessionId: string): Promise<AnaResponse> {
  const last = shown[shown.length - 1];
  if (!last) throw new ApiError(404, { error: "not_found", message: "No fixture conversation yet" });
  return { ...last, session_id: sessionId, messages: shown.flatMap((t) => t.messages) };
}
