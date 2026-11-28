// Typed registry of mock API responses (demo run: sheet1_identity, λ = 2.5 → root gap "identity").
// Used by client.ts when VITE_MOCK=1. Importing through these types makes tsc check every JSON file against types.ts.
import type {
  AttemptResponse, ChallengeAnswerResponse, ConfirmResponse, CostResponse, ErrorResponse, ExamResponse,
  InsightsResponse, MaxMessageResponse, MaxOpeningResponse, OriginalAnswerResponse, PublicPack,
  ReadinessAnswerResponse, SessionResponse,
} from "../types";

import health from "./health.json";
import modes from "./modes.json";
import packLinalgTum from "./pack_linalg_tum.json";
import sessionCreate from "./session_create.json";
import sessionCreateReadiness from "./session_create_readiness.json";
import sessionGet from "./session_get.json";
import attempt from "./attempt.json";
import readinessAnswer from "./readiness_answer.json";
import confirm from "./confirm.json";
import confirmDisagree from "./confirm_disagree.json";
import challengeAnswerWrong from "./challenge_answer_wrong.json";
import challengeAnswerCorrect1 from "./challenge_answer_correct_1.json";
import challengeAnswerCorrect2 from "./challenge_answer_correct_2.json";
import maxOpening from "./max_opening.json";
import maxMessage from "./max_message.json";
import maxMessageConvinced from "./max_message_convinced.json";
import examine from "./examine.json";
import examineNotFixed from "./examine_not_fixed.json";
import originalAnswerWrong from "./original_answer_wrong.json";
import originalAnswer from "./original_answer.json";
import insights from "./insights.json";
import cost from "./cost.json";
import errorInvalidPhase from "./error_invalid_phase.json";

export interface HealthResponse { ok: boolean; llm_provider: "bedrock" | "openrouter" | "mock" }
export interface ModeInfo {
  mode: "tum" | "charity";
  pack_id: string;
  title: { de: string; en: string };
  branding: { primary: string; logo_text: string };
}

export const mocks = {
  health: health as HealthResponse,                                            // GET  /api/health
  modes: modes as ModeInfo[],                                                  // GET  /api/modes
  packLinalgTum: packLinalgTum as PublicPack,                                  // GET  /api/packs/linalg_tum
  sessionCreate: sessionCreate as SessionResponse,                             // POST /api/sessions (entry=upload)
  sessionCreateReadiness: sessionCreateReadiness as SessionResponse,           // POST /api/sessions (entry=readiness)
  sessionGet: sessionGet as SessionResponse,                                   // GET  /api/sessions/{id}
  attempt: attempt as AttemptResponse,                                         // POST /attempt
  readinessAnswer: readinessAnswer as ReadinessAnswerResponse,                 // POST /readiness/answer
  confirm: confirm as ConfirmResponse,                                         // POST /confirm agrees=true
  confirmDisagree: confirmDisagree as ConfirmResponse,                         // POST /confirm agrees=false
  challengeAnswerWrong: challengeAnswerWrong as ChallengeAnswerResponse,       // POST /challenge/answer
  challengeAnswerCorrect1: challengeAnswerCorrect1 as ChallengeAnswerResponse, //   1st correct → shaky
  challengeAnswerCorrect2: challengeAnswerCorrect2 as ChallengeAnswerResponse, //   2nd correct → teach_max
  maxOpening: maxOpening as MaxOpeningResponse,                                // GET  /max/opening
  maxMessage: maxMessage as MaxMessageResponse,                                // POST /max (wavering)
  maxMessageConvinced: maxMessageConvinced as MaxMessageResponse,              // POST /max (convinced)
  examine: examine as ExamResponse,                                            // POST /examine fixed=true
  examineNotFixed: examineNotFixed as ExamResponse,                            // POST /examine fixed=false
  originalAnswerWrong: originalAnswerWrong as OriginalAnswerResponse,          // POST /original/answer wrong
  originalAnswer: originalAnswer as OriginalAnswerResponse,                    // POST /original/answer → done + proof
  insights: insights as InsightsResponse,                                      // GET  /api/insights?mode=tum
  cost: cost as CostResponse,                                                  // GET  /api/cost?session_id=s_demo1
  errorInvalidPhase: errorInvalidPhase as ErrorResponse,                       // 409 example
};
