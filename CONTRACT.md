# EqualStart — API contract (frozen Sat 12:30)

Source of truth for types: `backend/app/schemas.py` (Pydantic) and its mirror `frontend/src/api/types.ts`.
Base URL: `/api`. JSON everywhere except `POST /attempt` (multipart).
Every session-scoped response extends **SessionMeta**:

```json
{ "session_id": "s_8f2a", "phase": "confirm",
  "graph": { "nodes": [{"id": "identity", "state": "root_gap"}], "backtrack_path": ["eigval","char_poly","identity"] },
  "session_cost_eur": 0.0042, "leaks_blocked": 0 }
```

Errors: HTTP 4xx/5xx with `{ "error": "invalid_phase", "message": "..." }`.
Error codes: `invalid_phase`, `not_found`, `bad_answer_format`, `llm_unavailable`, `budget_exceeded`.

---

## Phase machine

```
entry=upload:     upload ──/attempt──▶ confirm
entry=readiness:  readiness ──/readiness/answer (until next_item=null)──▶ confirm
                                                   (or done if no gap found)
confirm ──/confirm agrees=true──▶ challenge
confirm ──/confirm agrees=false─▶ confirm   (alternative diagnosis promoted; 2nd "no" → challenge on best guess)
challenge ──/challenge/answer (2 correct in a row on root node)──▶ teach_max
teach_max ──/max (n turns) … /examine fixed=true──▶ retry_original
teach_max ──/examine fixed=false, attempt 1──▶ teach_max (Max stays confused, new round)
teach_max ──/examine fixed=false, attempt 2──▶ escalated   (EscalationBrief created)
retry_original ──/original/answer correct──▶ done (ProofOfUnderstanding)
retry_original ──/original/answer wrong────▶ retry_original (feedback, no answer revealed)
```

Calling an endpoint in the wrong phase → `409 invalid_phase`.

## Node colouring rules (backend computes, frontend only renders)

| Event | Effect |
|---|---|
| Diagnosis | nodes in `backtrack_path` → `on_path`; root → `root_gap` |
| 1 correct challenge on root | root → `shaky` |
| Examiner `fixed=true` | root → `mastered` |
| Original solved | every `on_path` node → `mastered` |
| Readiness item correct / wrong | that node → `mastered` / `root_gap` candidate |

Frontend animates `backtrack_path` in order (target first, root last), ~400 ms per node.

---

## Endpoints

### Static
| Method | Path | Response |
|---|---|---|
| GET | `/api/health` | `HealthResponse` `{ "ok": true, "llm_provider": "bedrock" \| "openrouter" \| "mock" }` |
| GET | `/api/modes` | `ModeInfo[]` `[{ "mode": "tum", "pack_id": "linalg_tum", "title": {...}, "branding": {...} }]` |
| GET | `/api/packs/{pack_id}` | `PublicPack` (answers stripped) |

### Session
| Method | Path | Body | Response |
|---|---|---|---|
| POST | `/api/sessions` | `CreateSessionRequest` | `SessionResponse` (phase `upload` or `readiness`) |
| GET | `/api/sessions/{id}` | – | `SessionResponse` (resume after reload) |
| POST | `/api/sessions/{id}/attempt` | multipart: `image` (jpg/png, ≤1600px long side, client-resized) **or** `text` (typed steps, one per line) **or** `demo_attempt_id` | `AttemptResponse` |
| POST | `/api/sessions/{id}/readiness/answer` | `ReadinessAnswerRequest` | `ReadinessAnswerResponse` |
| POST | `/api/sessions/{id}/confirm` | `ConfirmRequest` | `ConfirmResponse` |
| POST | `/api/sessions/{id}/challenge/answer` | `ChallengeAnswerRequest` | `ChallengeAnswerResponse` |
| GET | `/api/sessions/{id}/max/opening` | – | `MaxOpeningResponse` (Max states his confusion) |
| POST | `/api/sessions/{id}/max` | `MaxMessageRequest` | `MaxMessageResponse` |
| POST | `/api/sessions/{id}/examine` | – | `ExamResponse` |
| POST | `/api/sessions/{id}/original/answer` | `OriginalAnswerRequest` | `OriginalAnswerResponse` |

### Org + cost
| Method | Path | Response |
|---|---|---|
| GET | `/api/insights?mode=tum` | `InsightsResponse` (lecturer heatmap / volunteer escalations) |
| GET | `/api/cost?session_id=…` | `CostResponse` (omit session_id → totals only) |

---

## Answer formats

`answer` is always JSON. Backend normalises strings ("1/2", "-3", "0.5").

| format | example answer | check |
|---|---|---|
| `number` | `-5` or `"-5"` | abs diff ≤ tolerance |
| `fraction` | `"7/12"` | `Fraction` equality (accepts equivalent forms, `0.5` = `"1/2"`) |
| `set` | `[5, 2]` | order-free multiset equality |
| `vector` | `[4, 6]` | element-wise |
| `matrix` | `[[2,1],[4,3]]` | element-wise |
| `poly` | `[1, -7, 10]` | coefficients, highest degree first |
| `choice` | `"B"` | exact |

The frontend renders inputs per format: one text box (number/fraction/choice), comma list (set/vector/poly), 2×2 grid (matrix).

---

## Example payloads

**POST /api/sessions**
```json
{ "mode": "tum", "entry": "upload", "learner_lang": "ar" }
```
→
```json
{ "session_id": "s_8f2a", "phase": "upload", "mode": "tum", "pack_id": "linalg_tum", "learner_lang": "ar",
  "original_problem": { "challenge_id": "orig_eig_1", "node_id": "eigval",
    "prompt_md": "Find all eigenvalues of $A=\\begin{pmatrix}4&1\\\\2&3\\end{pmatrix}$.", "answer_format": "set" },
  "graph": { "nodes": [{"id":"eigval","state":"unknown"}], "backtrack_path": [] },
  "session_cost_eur": 0, "leaks_blocked": 0 }
```

**POST /api/sessions/s_8f2a/attempt** (multipart `image=@sheet1.jpg`) →
```json
{ "phase": "confirm",
  "steps": [ {"index":0,"content":"det(A - λ) = det [[4-λ, 1-λ],[2-λ, 3-λ]]"},
             {"index":1,"content":"= (4-λ)(3-λ) - (1-λ)(2-λ) = 10 - 4λ"},
             {"index":2,"content":"λ = 2.5"} ],
  "diagnosis": { "root_node_id": "identity", "misconception_id": "identity_all_entries",
    "misconception_text": "You subtracted λ from every entry of A, not only from the diagonal.",
    "evidence_step_index": 0, "evidence_quote": "[[4-λ, 1-λ],[2-λ, 3-λ]]", "confidence": 0.91,
    "explanation_md": "Your determinant work is fine — the problem starts one step earlier, when you built $A-\\lambda I$.",
    "alternatives": [ {"root_node_id":"char_poly","misconception_id":"char_poly_det_minus_lambda","confidence":0.06} ] },
  "graph": { "nodes": [...], "backtrack_path": ["eigval","char_poly","identity"] },
  "session_id": "s_8f2a", "session_cost_eur": 0.0061, "leaks_blocked": 0 }
```

**POST /api/sessions/s_8f2a/max** `{ "message": "λI only has λ on the diagonal, the off-diagonal entries are 0" }` →
```json
{ "reply": "Wait… so for A − λI the 1 and the 2 just stay? Why does I have zeros there?",
  "reply_native": "…", "mood": "wavering", "turn": 3,
  "terms_highlighted": [ {"de":"Einheitsmatrix","en":"identity matrix"} ],
  "phase": "teach_max", "session_cost_eur": 0.0089, "leaks_blocked": 0, "graph": {...}, "session_id": "s_8f2a" }
```

**POST /api/sessions/s_8f2a/examine** →
```json
{ "fixed": true, "attempt": 1,
  "scores": { "correctness": 3, "clarity": 2, "terminology": 2 },
  "evidence_quotes": ["λI only has λ on the diagonal, the off-diagonal entries are 0"],
  "terms_used_correctly": [ {"de":"Einheitsmatrix","en":"identity matrix"} ],
  "verdict_md": "You fixed Max's exact misconception and explained *why* the off-diagonal stays.",
  "phase": "retry_original", "graph": {...}, "session_id": "s_8f2a", "session_cost_eur": 0.0121, "leaks_blocked": 0 }
```

---

## Rules both sides rely on

1. **Answers never leave the backend** — `PackChallenge.answer` and `OriginalProblem.answer` are stripped from every response.
2. **LLM output is validated** against the Pydantic models; `root_node_id`/`misconception_id` must exist in the pack, otherwise retry once, then fall back to the highest-confidence valid candidate.
3. **Guard** runs on every Max reply and every `explanation_md`/`feedback_md`; a leaked final answer is replaced and `leaks_blocked += 1`.
4. **Cost** is logged per LLM call (role, model, tokens, eur) and summed into `session_cost_eur`.
5. `MOCK_LLM=1` makes every agent return deterministic pack-based output (uses `demo_attempts`) — use it for frontend dev and to save the OpenRouter budget.
