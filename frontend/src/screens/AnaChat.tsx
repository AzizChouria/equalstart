// Ana, the mentor agent, as the main experience: chat on the left, the "Student file" board on the right.
// Ana decides WHAT happens (a stage machine on the server); this screen renders her messages and her ui_actions
// with the existing components. Answers are posted to the endpoints Ana names and graded by code, never here.
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { AnaEvent, AnaMessage, AnaRequest, AnaResponse, AnaStage, Chip, MentorQuestionPayload, DiagnosticQuestionPayload, RequestUpload, ShowQuestion, UiAction } from "../api/ana";
import { ApiError, getChat, postAnswer, postChat, usingFixtures } from "../api/client";
import { AnswerInput } from "../components/AnswerInput";
import { Icon } from "../components/Icon";
import { Markdown } from "../components/Markdown";
import { MentorQuestionForm } from "../components/MentorQuestionForm";
import { Board, EMPTY_BOARD, StudentFile } from "../components/StudentFile";
import { describeError } from "../lib/errors";
import { loadJson, saveJson } from "../lib/storage";
import { usePrefs } from "../lib/prefs";
import { btnPrimary, btnSecondary, field, panel } from "../lib/ui";
import { Upload } from "./Upload";

const TROUBLE = "having trouble reaching my model";
const SLOW_MS = 2500;
const boardKey = (sid: string) => `equalstart.ana.board.${sid}`;

/** Fold one response's ui_actions into the board. Chips, questions and uploads live in the chat, not on the board. */
function applyToBoard(board: Board, actions: UiAction[]): Board {
  let next = board;
  for (const a of actions) {
    if (a.type === "show_prerequisites") next = { ...next, goal: a.payload.goal, prerequisites: a.payload.prerequisites };
    else if (a.type === "update_graph") next = { ...next, graph: a.payload.graph };
    else if (a.type === "show_finding") next = { ...next, finding: a.payload.finding };
    else if (a.type === "show_prescription") next = { ...next, roadmap: a.payload.roadmap };
    else if (a.type === "start_module") next = { ...next, moduleId: a.payload.module_id };
  }
  return next;
}

type Busy = null | "typing" | "building";
interface Failure { message: string; retry: () => void }

function Avatar({ size = 40 }: { size?: number }) {
  return (
    <span aria-hidden="true" style={{ width: size, height: size }}
      className="flex shrink-0 items-center justify-center rounded-full bg-primary font-display text-lg font-bold text-primary-fg">A</span>
  );
}

function Typing({ busy, slow }: { busy: Exclude<Busy, null>; slow: boolean }) {
  const building = busy === "building" && slow;
  return (
    <div role="status" className="flex items-start gap-3">
      <Avatar size={32} />
      <div className="max-w-full rounded-2xl rounded-tl-sm border border-line bg-surface px-4 py-3">
        {building ? (
          <div className="w-64 max-w-full">
            <p className="font-semibold">Ana is preparing your check…</p>
            <div className="mt-2 h-2 overflow-hidden rounded-full border border-line bg-idle-bg" aria-hidden="true">
              <div className="indeterminate-bar h-full w-1/4 rounded-full bg-primary" />
            </div>
            <p className="mt-2 text-sm text-muted">She is writing questions for you. This can take several seconds.</p>
          </div>
        ) : (
          <>
            <span aria-hidden="true" className="inline-flex gap-1">
              {[0, 1, 2].map((i) => <span key={i} className="indeterminate-dot h-2 w-2 rounded-full bg-muted" style={{ animationDelay: `${i * 150}ms` }} />)}
            </span>
            <span className="sr-only">Ana is typing</span>
            {slow && <span className="ml-3 text-sm text-muted">Still working on it…</span>}
          </>
        )}
      </div>
    </div>
  );
}

function Bubble({ message }: { message: AnaMessage }) {
  const ana = message.role === "ana";
  return (
    <li className={`flex items-start gap-3 ${ana ? "" : "flex-row-reverse"}`}>
      {ana && <Avatar size={32} />}
      <div className={`max-w-[85%] rounded-2xl border px-4 py-3 ${ana ? "rounded-tl-sm border-line bg-surface" : "rounded-tr-sm border-primary bg-primary-soft"}`}>
        <span className="sr-only">{ana ? "Ana: " : "You: "}</span>
        <Markdown text={message.text_md} />
      </div>
    </li>
  );
}

function MentorQuestionCard({ payload, recorded, busy, onAnswer }: {
  payload: MentorQuestionPayload; recorded: boolean; busy: boolean; onAnswer: (choice: number | null) => void;
}) {
  return (
    <section aria-label="Question" className={`${panel} !p-4`}>
      {recorded ? (
        <p role="status" className="flex items-center gap-2 font-semibold"><Icon name="check" size={18} />Answer recorded. Ana will comment next.</p>
      ) : (
        <MentorQuestionForm key={payload.question.id} question={payload.question} busy={busy} onSubmit={onAnswer} />
      )}
    </section>
  );
}

function DiagnosticQuestionCard({ payload, recorded, busy, onAnswer }: {
  payload: DiagnosticQuestionPayload; recorded: boolean; busy: boolean; onAnswer: (answer: string | number, reasoning: string | null) => void;
}) {
  const [answer, setAnswer] = useState("");
  const [why, setWhy] = useState("");
  const [error, setError] = useState<string | null>(null);
  const q = payload.question;
  if (recorded) return <section className={`${panel} !p-4`}><p role="status" className="flex items-center gap-2 font-semibold"><Icon name="check" size={18} />Answer recorded. Ana will comment next.</p></section>;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const text = answer.trim();
    if (!text) { setError("Please enter an answer."); return; }
    const n = Number(text.replace(",", "."));
    if (q.answer_format === "number" && !Number.isFinite(n)) { setError("Please enter a finite number."); return; }
    onAnswer(q.answer_format === "number" ? n : text, why.trim() || null);
  };
  return (
    <form onSubmit={submit} noValidate className={`${panel} !p-4`}>
      <div className="font-semibold" lang={q.lang}><Markdown text={q.prompt_md} /></div>
      <div className="mt-4"><AnswerInput question={q} value={answer} onChange={(v) => { setAnswer(v); setError(null); }} disabled={busy} error={error} /></div>
      <label className="mt-3 block font-semibold">How did you get there? <span className="font-normal text-muted">(optional)</span>
        <textarea rows={2} value={why} disabled={busy} onChange={(e) => setWhy(e.target.value)} className={`mt-1 ${field}`} />
      </label>
      <button type="submit" disabled={busy} className={`mt-4 ${btnPrimary}`}>{busy ? "Saving…" : "Submit answer"}</button>
    </form>
  );
}

function UploadCard({ payload, goal, onCourse }: { payload: RequestUpload; goal: string; onCourse: (courseId: string) => void }) {
  return (
    <section aria-label={`Add a PDF for ${payload.prerequisite}`} className={`${panel} !p-4`}>
      <p className="mb-3 text-sm text-muted">{payload.reason}</p>
      <Upload compact focus={{ target: goal, prerequisite: payload.prerequisite, reason: payload.reason }} onCourse={(c) => onCourse(c.course_id)} />
    </section>
  );
}

interface Props {
  sessionId: string;
  /** Turns already received (the opening and the goal), so the chat opens with Ana's first message without a GET. */
  initial?: AnaResponse[];
  /** The goal the student typed, when its turn failed: it is sent again from inside the chat (with a Retry on failure). */
  goal?: string;
}

export function AnaChat({ sessionId, initial, goal }: Props) {
  const { announce } = usePrefs();
  const sid = useRef(sessionId);
  const [messages, setMessages] = useState<AnaMessage[]>([]);
  const [stage, setStage] = useState<AnaStage>("intake_goal");
  const [pending, setPending] = useState<UiAction[]>([]);
  const [board, setBoard] = useState<Board>(() => loadJson<Board>(boardKey(sessionId), EMPTY_BOARD));
  const [busy, setBusy] = useState<Busy>(null);
  const [slow, setSlow] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [recorded, setRecorded] = useState<string | null>(null);
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [retryGoal, setRetryGoal] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef(stage);
  stageRef.current = stage;

  // Persist the board: the server restores history, stage and pending actions, but only the latest turn's cards.
  useEffect(() => { if (!booting) saveJson(boardKey(sid.current), board); }, [board, booting]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [messages, busy, pending]);
  useEffect(() => {
    if (!busy) { setSlow(false); return; }
    const t = window.setTimeout(() => setSlow(true), SLOW_MS);
    return () => window.clearTimeout(t);
  }, [busy]);

  /** Take one live turn: new messages are appended, pending actions replaced, the board folded. */
  const applyTurn = useCallback((r: AnaResponse) => {
    setMessages((m) => [...m, ...r.messages]);
    setStage(r.stage);
    setPending(r.ui_actions);
    setBoard((b) => applyToBoard(b, r.ui_actions));
    setRecorded(null);
    if (r.messages.length) announce(r.messages.map((x) => x.text_md.replace(/\*\*/g, "")).join(" "));
  }, [announce]);

  const reload = useCallback(async () => {
    const r = await getChat(sid.current);
    setMessages(r.messages);
    setStage(r.stage);
    setPending(r.ui_actions);
    setBoard((b) => applyToBoard(b, r.ui_actions));
    setRecorded(null);
  }, []);

  // First load: either the turns the goal page already received, or a restore from the server (reload).
  const booted = useRef(false);
  useEffect(() => {
    if (booted.current) return;  // React StrictMode runs effects twice in development: apply the first turns once
    booted.current = true;
    (async () => {
      try {
        if (initial?.length) initial.forEach(applyTurn);
        else await reload();
      } catch (e) {
        setBootError(e instanceof ApiError && e.status === 404 ? "This conversation could not be found. Start a new one." : describeError(e));
      } finally {
        setBooting(false);
        if (goal) setRetryGoal(true);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Run one operation. Failures keep a Retry that re-runs the SAME operation (the same submission_ids). */
  const run = useCallback(async (op: () => Promise<void>, kind: Exclude<Busy, null>) => {
    setBusy(kind); setFailure(null);
    try {
      await op();
    } catch (e) {
      if (e instanceof ApiError && e.code === "submission_conflict") {
        try { await reload(); } catch (e2) { setFailure({ message: describeError(e2), retry: () => void run(op, kind) }); }
      } else {
        const message = describeError(e);
        setFailure({ message, retry: () => void run(op, kind) });
        announce(message, "assertive");
      }
    } finally {
      setBusy(null);
    }
  }, [announce, reload]);

  /** A turn: fresh UUID per request; the body is built once, so Retry resends it unchanged. */
  const send = useCallback((payload: { message: string } | { event: AnaEvent }, kind?: Exclude<Busy, null>) => {
    const body = { submission_id: crypto.randomUUID(), session_id: sid.current, ...payload } as AnaRequest;
    const event = "event" in payload ? payload.event : null;
    const buildsCheck = stageRef.current === "request_material" && (event?.type === "pdf_uploaded" || event?.chip === "skip" || event?.chip === "continue")
      || event?.type === "answer_graded";
    if ("message" in payload) setMessages((m) => [...m, { role: "user", text_md: payload.message }]);
    void run(async () => applyTurn(await postChat(body)), kind ?? (buildsCheck ? "building" : "typing"));
  }, [applyTurn, run]);

  useEffect(() => {
    if (retryGoal && goal) { setRetryGoal(false); send({ event: { type: "chip_selected", chip: "goal", value: goal } }); }
  }, [retryGoal, goal, send]);

  const sendChip = (c: Chip) => send({ event: { type: "chip_selected", chip: c.chip, value: c.value, ...(c.prerequisite_id ? { prerequisite_id: c.prerequisite_id } : {}) } });

  /** Post the answer to the endpoint Ana named, then tell Ana it was graded. Both steps are retried together. */
  const answer = (path: string, answerBody: Record<string, unknown>, questionId: string) => {
    const chat = { submission_id: crypto.randomUUID(), session_id: sid.current, event: { type: "answer_graded", question_id: questionId } } as AnaRequest;
    void run(async () => {
      await postAnswer(path, answerBody);
      setRecorded(questionId);
      applyTurn(await postChat(chat));
    }, "building");
  };

  const composer = (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setDraft("");
    send({ message: text });
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); composer(e); }
  };

  const last = [...messages].reverse().find((m) => m.role === "ana");
  const modelDown = !!last && last.text_md.toLowerCase().includes(TROUBLE);
  let chips: Chip[] | undefined; let ask: ShowQuestion | undefined; let upload: RequestUpload | undefined;
  for (const a of pending) {
    if (a.type === "show_chips") chips = a.payload.chips;
    else if (a.type === "show_question") ask = a.payload;
    else if (a.type === "request_upload") upload = a.payload;
  }
  const locked = busy !== null;

  if (booting) return <p className="text-muted" role="status">Opening your conversation with Ana…</p>;
  if (bootError) return (
    <div>
      <p className="rounded-xl border border-danger-fg bg-danger-bg px-4 py-3 font-semibold text-danger-fg" role="alert">{bootError}</p>
      <a href={window.location.pathname} className={`mt-4 ${btnSecondary}`}>Start over</a>
    </div>
  );

  return (
    <div className="grid gap-8 lg:grid-cols-5 lg:items-start">
      <section aria-labelledby="ana-h" className="flex flex-col rounded-2xl border border-line bg-bg p-4 lg:sticky lg:top-4 lg:col-span-2 lg:max-h-[calc(100vh-2rem)]">
        <header className="flex items-center gap-3 border-b border-line pb-3">
          <Avatar />
          <h1 id="ana-h" className="font-display text-xl font-bold leading-tight">Ana — your study mentor</h1>
        </header>
        {usingFixtures && <p className="mt-3 rounded-lg border-2 border-warn-line bg-warn-bg px-3 py-2 text-sm font-semibold text-warn-fg" role="note">Demo fixtures — a recorded conversation, not a live one.</p>}
        {modelDown && (
          <p className="mt-3 flex items-start gap-2 rounded-lg border-2 border-warn-line bg-warn-bg px-3 py-2 font-semibold text-warn-fg" role="status">
            <Icon name="alert" size={20} className="mt-0.5" />Model unavailable — buttons still work.
          </p>
        )}

        <div className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
          <ol aria-live="polite" aria-relevant="additions" aria-label="Conversation with Ana" className="flex flex-col gap-3">
            {messages.map((m, i) => <Bubble key={i} message={m} />)}
          </ol>

          <div className="mt-4 flex flex-col gap-3">
            {busy && <Typing busy={busy} slow={slow} />}
            {failure && (
              <div role="alert" className="rounded-xl border-2 border-danger-fg bg-danger-bg px-4 py-3 text-danger-fg">
                <p className="font-semibold">{failure.message}</p>
                <button type="button" onClick={failure.retry} className={`mt-2 ${btnPrimary}`}>Retry</button>
              </div>
            )}
            {!busy && upload && (
              <UploadCard payload={upload} goal={board.goal ?? ""}
                onCourse={(courseId) => send({ event: { type: "pdf_uploaded", course_id: courseId, prerequisite_id: upload.prerequisite_id } })} />
            )}
            {ask && (busy === null || recorded !== null) && (
              ask.source === "mentor" ? (
                <MentorQuestionCard payload={ask} recorded={recorded === ask.question.id} busy={locked}
                  onAnswer={(choice) => answer(ask.answer.path, {
                    question_id: ask.question.id, choice,
                    assessment_source: ask.answer.assessment_source, assessment_id: ask.answer.assessment_id,
                  }, ask.question.id)} />
              ) : (
                <DiagnosticQuestionCard payload={ask} recorded={recorded === ask.question.question_id} busy={locked}
                  onAnswer={(value, reasoning) => answer(ask.answer.path, {
                    submission_id: crypto.randomUUID(), question_id: ask.question.question_id, answer: value, reasoning,
                  }, ask.question.question_id)} />
              )
            )}
            {!busy && chips && (
              <div role="group" aria-label="Quick replies" className="flex flex-wrap gap-2">
                {chips.map((c) => (
                  <button key={`${c.chip}-${c.value}-${c.prerequisite_id ?? ""}`} type="button" className={btnSecondary} onClick={() => sendChip(c)}>{c.label}</button>
                ))}
              </div>
            )}
          </div>
          <div ref={endRef} />
        </div>

        <form onSubmit={composer} className="mt-4 border-t border-line pt-3">
          <label htmlFor="ana-message" className="font-semibold">Message Ana</label>
          <p id="ana-hint" className="text-sm text-muted">Enter sends, Shift+Enter starts a new line.</p>
          <div className="mt-2 flex items-end gap-2">
            <textarea id="ana-message" aria-describedby="ana-hint" rows={2} value={draft} disabled={locked} maxLength={2000}
              onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} className={field} />
            <button type="submit" disabled={locked || !draft.trim()} className={btnPrimary}>Send</button>
          </div>
        </form>
      </section>

      <div className="lg:col-span-3"><StudentFile board={board} stage={stage} /></div>
    </div>
  );
}
