// Ana, the mentor agent, as the main experience: chat on the left, the "Student file" board on the right.
// Ana decides WHAT happens (a stage machine on the server); this screen renders her messages and her ui_actions
// with the existing components. Answers are posted to the endpoints Ana names and graded by code, never here.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from "react";
import type { AnaAction, AnaChip, AnaEvent, AnaRequest, AnaResponse } from "../api/types";
import type { AnaTurn, BoardSnapshot, ChipGroup, ChipsExtra, ExtraAction, OpenQuestion, DiagnosticQuestionPayload, MentorQuestionPayload, ShowQuestionPayload, UploadExtra, UploadSlot } from "../api/ana-extensions";
import { ApiError, getChat, postAnswer, postChat, usingFixtures } from "../api/client";
import { AnswerInput } from "../components/AnswerInput";
import { Icon } from "../components/Icon";
import { inline, Markdown } from "../components/Markdown";
import { MentorQuestionForm } from "../components/MentorQuestionForm";
import { Board, EMPTY_BOARD, StudentFile } from "../components/StudentFile";
import { TermBridge } from "../components/TermBridge";
import { describeError, SERVER_UNREACHABLE } from "../lib/errors";
import { LanguageProvider, translator, uiLanguage, useT } from "../lib/i18n";
import { loadJson, removeByPrefix, saveJson } from "../lib/storage";
import { usePrefs } from "../lib/prefs";
import { btnPrimary, btnSecondary, field, panel } from "../lib/ui";
import { Upload } from "./Upload";

/** How Ana says it in each language (backend/app/ana_text.py, "trouble"). */
const TROUBLE = ["having trouble reaching my model", "mal à joindre mon modèle", "erreiche mein modell gerade nicht"];
const SLOW_MS = 2500;         // a first hint next to the dots
const THINKING_MS = 12_000;   // "Ana is still thinking…" in the chat
const RETRY_MS = 45_000;      // then Retry, with the same submission_id (nothing is done twice)
type AnaMessage = AnaResponse["messages"][number];
type AnaStage = AnaResponse["stage"];
type UiAction = AnaAction | ExtraAction;
const BOARD_PREFIX = "equalstart.ana.board.";
const boardKey = (sid: string) => `${BOARD_PREFIX}${sid}`;
/** Forget every cached board in this browser ("New student"). */
export const clearBoards = () => removeByPrefix(BOARD_PREFIX);

/** Fold one response's ui_actions into the board. Chips, questions and uploads live in the chat, not on the board. */
function applyToBoard(board: Board, actions: UiAction[]): Board {
  let next = board;
  for (const a of actions) {
    if (a.type === "show_prerequisites") next = { ...next, goal: a.payload.goal, prerequisites: a.payload.prerequisites };
    else if (a.type === "update_graph") next = { ...next, graph: a.payload.graph };
    else if (a.type === "show_finding") next = { ...next, finding: a.payload.finding };
    else if (a.type === "show_prescription") next = { ...next, roadmap: a.payload.roadmap };
    else if (a.type === "update_notes") next = { ...next, notes: a.payload.notes, openReadings: a.payload.open_readings };
    else if (a.type === "start_module") next = { ...next, moduleId: a.payload.module_id };
  }
  return next;
}

/** The server's snapshot wins; the cached board only fills what the snapshot leaves empty (an older server, fixtures). */
function boardFromSnapshot(snapshot: BoardSnapshot | undefined, cached: Board): Board {
  if (!snapshot) return cached;
  return {
    goal: snapshot.goal ?? cached.goal,
    prerequisites: snapshot.prerequisites.length ? snapshot.prerequisites : cached.prerequisites,
    graph: snapshot.graph ?? cached.graph,
    finding: snapshot.finding ?? cached.finding,
    roadmap: snapshot.roadmap ?? cached.roadmap,
    moduleId: snapshot.module_id ?? cached.moduleId,
    notes: snapshot.notes ?? cached.notes,
    openReadings: snapshot.open_readings?.length ? snapshot.open_readings : cached.openReadings,
  };
}

type Busy = null | "typing" | "building" | "planning";
interface Failure { message: string; retry: () => void }

function Avatar({ size = 40 }: { size?: number }) {
  return (
    <span aria-hidden="true" style={{ width: size, height: size }}
      className="flex shrink-0 items-center justify-center rounded-full bg-primary font-display text-lg font-bold text-primary-fg">A</span>
  );
}

function Typing({ busy, slow, wait, onRetry }: { busy: Exclude<Busy, null>; slow: boolean; wait: 0 | 1 | 2; onRetry: () => void }) {
  const t = useT();
  // "planning" is only set once the server said the plan is not ready, so it needs no delay.
  const progress = busy === "planning" ? { title: t("planning"), note: t("planning_note") }
    : busy === "building" && slow ? { title: t("building"), note: t("building_note") }
    : null;
  return (
    <div role="status" className="flex items-start gap-3">
      <Avatar size={32} />
      <div className="max-w-full rounded-2xl rounded-tl-sm border border-line bg-surface px-4 py-3">
        {progress ? (
          <div className="w-64 max-w-full">
            <p className="font-semibold">{progress.title}</p>
            <div className="mt-2 h-2 overflow-hidden rounded-full border border-line bg-idle-bg" aria-hidden="true">
              <div className="indeterminate-bar h-full w-1/4 rounded-full bg-primary" />
            </div>
            <p className="mt-2 text-sm text-muted">{progress.note}</p>
            {wait >= 1 && <p className="mt-2 font-semibold">{t("still_thinking")}</p>}
          </div>
        ) : (
          <>
            <span aria-hidden="true" className="inline-flex gap-1">
              {[0, 1, 2].map((i) => <span key={i} className="indeterminate-dot h-2 w-2 rounded-full bg-muted" style={{ animationDelay: `${i * 150}ms` }} />)}
            </span>
            <span className="sr-only">{t("typing")}</span>
            {(slow || wait >= 1) && <span className={`ml-3 text-sm ${wait >= 1 ? "font-semibold" : "text-muted"}`}>{t(wait >= 1 ? "still_thinking" : "still_working")}</span>}
          </>
        )}
        {wait === 2 && (
          <div className="mt-3">
            <p className="text-sm text-muted">{t("stuck_note")}</p>
            <button type="button" onClick={onRetry} className={`mt-2 ${btnSecondary}`}>{t("retry")}</button>
          </div>
        )}
      </div>
    </div>
  );
}

function Bubble({ message }: { message: AnaMessage }) {
  const t = useT();
  const ana = message.role === "ana";
  return (
    <li data-ana={ana || undefined} className={`flex items-start gap-3 ${ana ? "" : "flex-row-reverse"}`}>
      {ana && <Avatar size={32} />}
      <div className={`min-w-0 max-w-[85%] rounded-2xl border px-4 py-3 [overflow-wrap:anywhere] ${ana ? "rounded-tl-sm border-line bg-surface" : "rounded-tr-sm border-primary bg-primary-soft"}`}>
        <span className="sr-only">{ana ? t("ana") : t("you")}: </span>
        <div dir="auto"><Markdown text={message.text_md} /></div>
      </div>
    </li>
  );
}

function MentorQuestionCard({ payload, recorded, busy, onAnswer }: {
  payload: MentorQuestionPayload; recorded: boolean; busy: boolean; onAnswer: (choice: number | null) => void;
}) {
  const t = useT();
  return (
    <section aria-label={payload.phase === "practice" ? t("lesson_practice") : payload.phase === "reassessment" ? t("fresh") : t("question")} className={`${panel} !p-4`}>
      {!recorded && payload.lesson && (
        <div className="mb-4 border-b border-line pb-4">
          <h3 className="font-display text-lg font-bold">{t("lesson")}{payload.lesson.topic ? `: ${payload.lesson.topic}` : ""}</h3>
          {payload.lesson.text_md && <div className="mt-2"><Markdown text={payload.lesson.text_md} /></div>}
          <TermBridge pairs={payload.lesson.term_bridge} />
        </div>
      )}
      {recorded ? (
        <p role="status" className="flex items-center gap-2 font-semibold"><Icon name="check" size={18} />{t("recorded")}</p>
      ) : (
        <MentorQuestionForm key={payload.question.id} question={payload.question} busy={busy} onSubmit={onAnswer}
          heading={payload.phase === "practice" ? t("practice") : payload.phase === "reassessment" ? t("fresh") : undefined} />
      )}
    </section>
  );
}

/** One open question per check. It is not graded, and the server never lets it change a graded result. */
function OpenQuestionCard({ payload, disabled, onSubmit }: { payload: OpenQuestion; disabled: boolean; onSubmit: (text: string) => void }) {
  const t = useT();
  const [text, setText] = useState("");
  if (payload.kind === "study_languages") {
    return (
      <form aria-label={payload.prompt} className={`${panel} !p-4`} onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        onSubmit([data.get("previous"), data.get("course")].join("\n"));
      }}>
        <p className="mb-3 font-semibold">{payload.prompt}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">{t("previous_study_language")}
            <input name="previous" className={`mt-1 ${field}`} maxLength={60} required disabled={disabled} />
          </label>
          <label className="text-sm font-semibold">{t("next_course_language")}
            <input name="course" className={`mt-1 ${field}`} maxLength={60} required disabled={disabled} />
          </label>
        </div>
        <button type="submit" disabled={disabled} className={`mt-3 ${btnPrimary}`}>{t("save_study_languages")}</button>
      </form>
    );
  }
  return (
    <form aria-label={t("open_title")} className={`${panel} !p-4`} onSubmit={(e) => { e.preventDefault(); if (text.trim()) onSubmit(text.trim()); }}>
      {/* Compact on purpose: on a laptop, the question, the field and the button must fit without scrolling. */}
      <p className="rounded-lg bg-idle-bg px-3 py-2 [overflow-wrap:anywhere]" lang={payload.language}>{inline(payload.prompt)}</p>
      <label htmlFor="open-answer" className="sr-only">{t("open_label")}</label>
      <textarea id="open-answer" aria-describedby="open-note" rows={2} maxLength={2000} value={text} disabled={disabled} dir="auto"
        placeholder={t("open_placeholder")} onChange={(e) => setText(e.target.value)} className={`mt-2 ${field}`} />
      <button type="submit" disabled={disabled || !text.trim()} className={`mt-1 ${btnPrimary}`}>{t("open_send")}</button>
      <p id="open-note" className="mt-2 text-sm text-muted">{t("open_note")}</p>
    </form>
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

/** One card for every prerequisite: an optional PDF per slot, then one submit. "Skip all" is a chip below it. */
function MaterialsCard({ slots, goal, disabled, uploading, onUploading, onSubmit }: {
  slots: UploadSlot[]; goal: string; disabled: boolean; uploading: boolean;
  onUploading: (uploading: boolean) => void; onSubmit: (pairs: [string, string][]) => void;
}) {
  const t = useT();
  const [added, setAdded] = useState<Record<string, { courseId: string; title: string }>>({});
  const [open, setOpen] = useState<string | null>(null);
  const count = Object.keys(added).length;
  return (
    <section aria-label={t("pdfs")} className={`${panel} !p-4`}>
      <h3 className="font-display text-lg font-bold">{t("pdfs")}</h3>
      <ul className="mt-3 flex flex-col gap-3">
        {slots.map((slot) => {
          const done = added[slot.prerequisite_id];
          return (
            <li key={slot.prerequisite_id} className="rounded-xl border border-line p-3">
              <p className="font-semibold">{slot.prerequisite}</p>
              {done ? <p className="mt-1 flex items-center gap-2 text-sm"><Icon name="check" size={16} />{t("pdf_added", { title: done.title })}</p>
                : open === slot.prerequisite_id ? (
                  <div className="mt-2">
                    <Upload compact focus={{ target: goal, prerequisite: slot.prerequisite, reason: slot.reason }} onPending={onUploading}
                      onCourse={(c) => { setAdded((a) => ({ ...a, [slot.prerequisite_id]: { courseId: c.course_id, title: c.title } })); setOpen(null); }} />
                    <button type="button" disabled={uploading} className="mt-2 min-h-11 font-semibold text-primary underline disabled:opacity-50" onClick={() => setOpen(null)}>{t("cancel")}</button>
                  </div>
                ) : <button type="button" disabled={disabled || uploading} className={`mt-2 ${btnSecondary}`} onClick={() => setOpen(slot.prerequisite_id)}>{t("add_pdf", { name: slot.prerequisite })}</button>}
            </li>
          );
        })}
      </ul>
      <button type="button" disabled={disabled || uploading || count === 0} className={`mt-4 ${btnPrimary}`}
        onClick={() => onSubmit(Object.entries(added).map(([id, v]) => [id, v.courseId]))}>
        {count === 0 ? t("continue_none") : count === 1 ? t("continue_one") : t("continue_many", { n: count })}
      </button>
    </section>
  );
}

/** One row of 1–5 per prerequisite and one submit: a single turn for all of them. */
function RatingCard({ groups, submit, disabled, onSubmit }: {
  groups: ChipGroup[]; submit: { chip: string; label: string }; disabled: boolean; onSubmit: (value: string) => void;
}) {
  const t = useT();
  const [picked, setPicked] = useState<Record<string, string>>(() =>
    Object.fromEntries(groups.filter((g) => g.selected).map((g) => [g.id, String(g.selected)])));
  const complete = groups.every((g) => picked[g.id]);
  return (
    <form className={`${panel} !p-4`} onSubmit={(e) => { e.preventDefault(); if (complete) onSubmit(groups.map((g) => `${g.id}:${picked[g.id]}`).join(",")); }}>
      <div className="flex flex-col gap-4">
        {groups.map((g) => (
          <fieldset key={g.id} disabled={disabled}>
            <legend className="font-semibold">{g.label}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {g.options.map((o) => (
                <label key={o.value} className={`flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg border-2 px-3 font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus ${picked[g.id] === o.value ? "border-primary bg-primary text-primary-fg" : "border-control bg-surface"}`}>
                  <input type="radio" name={`rate-${g.id}`} value={o.value} checked={picked[g.id] === o.value} className="sr-only"
                    onChange={() => setPicked((p) => ({ ...p, [g.id]: o.value }))} />
                  {o.label}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <p className="mt-3 text-sm text-muted">{t("legend")}</p>
      <button type="submit" disabled={disabled || !complete} className={`mt-3 ${btnPrimary}`}>{submit.label}</button>
    </form>
  );
}

interface Props {
  sessionId: string;
  /** Turns already received (the opening and the goal), so the chat opens with Ana's first message without a GET. */
  initial?: AnaTurn[];
  /** The goal the student typed, when its turn failed: it is sent again from inside the chat (with a Retry on failure). */
  goal?: string;
}

export function AnaChat({ sessionId, initial, goal }: Props) {
  const { announce } = usePrefs();
  const sid = useRef(sessionId);
  const [messages, setMessages] = useState<AnaMessage[]>([]);
  const [stage, setStage] = useState<AnaStage>("intake_goal");
  const [pending, setPending] = useState<UiAction[]>([]);
  const [board, setBoard] = useState<Board>(() => ({ ...EMPTY_BOARD, ...loadJson<Partial<Board>>(boardKey(sessionId), {}) }));
  const [language, setLanguage] = useState("en");
  const t = useMemo(() => translator(language), [language]);
  const errorText = useRef(describeError);
  errorText.current = (e) => e instanceof ApiError && e.code === "provider_timeout" ? t("err_timeout")
    : e instanceof ApiError && e.code === "provider_error" ? t("err_provider")
    : describeError(e) === SERVER_UNREACHABLE ? t("err_unreachable") : describeError(e);
  const [busy, setBusy] = useState<Busy>(null);
  const [slow, setSlow] = useState(false);
  const [wait, setWait] = useState<0 | 1 | 2>(0);  // 1: still thinking (12 s), 2: Retry is offered (45 s)
  const [attemptNo, setAttemptNo] = useState(0);   // restarts the timers when Retry sends the request again
  const attempt = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const lastRun = useRef<{ op: (signal: AbortSignal) => Promise<void>; kind: Exclude<Busy, null> } | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [recorded, setRecorded] = useState<string | null>(null);
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);  // a PDF is being sent: leaving the card now would drop it
  const [draft, setDraft] = useState("");
  const [retryGoal, setRetryGoal] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const [panelMax, setPanelMax] = useState<string>();
  const inFlight = useRef(false);  // set at once, unlike `busy`, which only changes with the next render
  const alive = useRef(true);      // false after "New student": late answers must not touch the page
  const stageRef = useRef(stage);
  stageRef.current = stage;

  // Persist the board: the server restores history, stage and pending actions, but only the latest turn's cards.
  useEffect(() => { if (!booting) saveJson(boardKey(sid.current), board); }, [board, booting]);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  // Next to the board (wide screens) the panel ends at the bottom of the window, so the message box is always visible.
  // The space above it depends on the header, which grows with the text size: measure it instead of guessing.
  const ready = !booting && !bootError;
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!ready || !grid) return;
    const measure = () => setPanelMax(`max(22rem, calc(100dvh - ${Math.round(grid.getBoundingClientRect().top + window.scrollY)}px - 1rem))`);
    measure();
    const observer = new ResizeObserver(measure);
    const header = document.querySelector("header");
    if (header) observer.observe(header);
    observer.observe(document.documentElement);
    return () => observer.disconnect();
  }, [ready]);

  // Follow the conversation inside the panel without moving the page. While Ana is answering, show the end. Once she has
  // answered, also show the end, unless that would cut off the start of her message: then start at its first line.
  useEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    const latest = [...box.querySelectorAll<HTMLElement>("[data-ana]")].pop();
    if (box.scrollHeight <= box.clientHeight + 1) {
      // Narrow screens: the panel is as tall as its content and the page scrolls instead.
      if (window.matchMedia("(min-width: 1024px)").matches) return;
      (busy ? endRef.current : latest)?.scrollIntoView({ block: busy ? "end" : "start" });
      return;
    }
    const end = box.scrollHeight - box.clientHeight;
    const start = latest ? latest.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 4 : end;
    box.scrollTop = busy ? end : Math.min(end, start);
  }, [messages, busy, pending, recorded, ready, panelMax, wait]);  // `wait`: the Retry button must not stay below the fold
  useEffect(() => {
    setSlow(false); setWait(0);
    if (!busy) return;
    const timers = [window.setTimeout(() => setSlow(true), SLOW_MS), window.setTimeout(() => setWait(1), THINKING_MS),
                    window.setTimeout(() => setWait(2), RETRY_MS)];
    return () => timers.forEach(window.clearTimeout);
  }, [busy, attemptNo]);

  /** Take one live turn: new messages are appended, pending actions replaced, the board folded. */
  const applyTurn = useCallback((r: AnaTurn) => {
    if (!alive.current) return;
    if (r.language) setLanguage(r.language);
    setMessages((m) => [...m, ...r.messages]);
    setStage(r.stage);
    setPending(r.ui_actions);
    setBoard((b) => applyToBoard(b, r.ui_actions));
    setRecorded(null);
    if (r.messages.length) announce(r.messages.map((x) => x.text_md.replace(/\*\*/g, "")).join(" "));
  }, [announce]);

  const reload = useCallback(async () => {
    const r = await getChat(sid.current);
    if (!alive.current) return;
    if (r.language) setLanguage(r.language);
    setMessages(r.messages);
    setStage(r.stage);
    setPending(r.ui_actions);
    setBoard((b) => applyToBoard(boardFromSnapshot(r.board, b), r.ui_actions));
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
  const run = useCallback(async (op: (signal: AbortSignal) => Promise<void>, kind: Exclude<Busy, null>, again = false) => {
    if (inFlight.current && !again) return;  // one request at a time: a double click is the same click
    controller.current?.abort();             // Retry while the first request is still running: stop waiting for it (not the server)
    const mine = ++attempt.current, signal = (controller.current = new AbortController()).signal;
    lastRun.current = { op, kind };
    inFlight.current = true;
    setBusy(kind); setFailure(null); setAttemptNo(mine);
    try {
      await op(signal);
    } catch (e) {
      if (!alive.current || mine !== attempt.current) return;  // an older attempt that Retry replaced
      if (e instanceof ApiError && e.code === "submission_conflict") {
        try { await reload(); } catch (e2) { setFailure({ message: errorText.current(e2), retry: () => void run(op, kind) }); }
      } else {
        const message = errorText.current(e);
        setFailure({ message, retry: () => void run(op, kind) });
        announce(message, "assertive");
      }
    } finally {
      if (mine === attempt.current) { inFlight.current = false; setBusy(null); }
    }
  }, [announce, reload]);

  /** A turn: fresh UUID per request; the body is built once, so Retry resends it unchanged. */
  const send = useCallback((payload: { message: string } | { event: AnaEvent }, kind?: Exclude<Busy, null>) => {
    const body = { submission_id: crypto.randomUUID(), session_id: sid.current, ...payload } as AnaRequest;
    const event = "event" in payload ? payload.event : null;
    const buildsCheck = stageRef.current === "request_material" && (event?.type === "pdf_uploaded" || ["skip", "skip_all", "materials", "continue"].includes(event && "chip" in event ? event.chip : ""))
      || (!!event && "chip" in event && ["open_answer", "skip_open"].includes(event.chip))  // then the next check, or the diagnosis
      || event?.type === "answer_graded";
    const asksForPlan = stageRef.current === "diagnosis" && !!event && "chip" in event && event.chip === "continue";
    void run(async (signal) => {
      let waiting = true;
      // The plan is written in the background since the diagnosis: only say so if it is not ready yet.
      if (asksForPlan) void getChat(sid.current).then((view) => { if (waiting && view.board?.plan_ready === false) setBusy("planning"); }, () => {});
      try { applyTurn(await postChat(body, signal)); } finally { waiting = false; }
    }, kind ?? (buildsCheck ? "building" : "typing"));
  }, [applyTurn, run]);

  useEffect(() => {
    if (retryGoal && goal) { setRetryGoal(false); send({ event: { type: "chip_selected", chip: "goal", value: goal } }); }
  }, [retryGoal, goal, send]);

  const sendChip = (c: AnaChip) => send({ event: { type: "chip_selected", chip: c.chip, value: c.value, ...(c.prerequisite_id ? { prerequisite_id: c.prerequisite_id } : {}) } });

  /** Post the answer to the endpoint Ana named, then tell Ana it was graded. Both steps are retried together. */
  const answer = (path: string, answerBody: Record<string, unknown>, questionId: string) => {
    const chat = { submission_id: crypto.randomUUID(), session_id: sid.current, event: { type: "answer_graded", question_id: questionId } } as AnaRequest;
    void run(async (signal) => {
      await postAnswer(path, answerBody, signal);
      setRecorded(questionId);
      applyTurn(await postChat(chat, signal));
    }, stageRef.current === "first_dose" ? "typing" : "building");
  };

  const composer = (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || inFlight.current || uploading) return;  // nothing to send, or not now: keep what was typed
    setDraft("");
    send({ message: text });
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); composer(e); }
  };

  const last = [...messages].reverse().find((m) => m.role === "ana");
  const modelDown = !!last && TROUBLE.some((phrase) => last.text_md.toLowerCase().includes(phrase));
  let chipsAction: (AnaChip[] & ChipsExtra) | undefined; let ask: ShowQuestionPayload | undefined; let open: OpenQuestion | undefined; let upload: (UploadExtra & { prerequisite_id: string; prerequisite: string; reason: string }) | undefined;
  let chipsExtra: ChipsExtra = {};
  for (const a of pending) {
    if (a.type === "show_chips") { chipsAction = a.payload.chips as AnaChip[] & ChipsExtra; chipsExtra = a.payload as ChipsExtra; }
    else if (a.type === "show_question") ask = a.payload;
    else if (a.type === "ask_open_question") open = a.payload;
    else if (a.type === "request_upload") upload = a.payload as typeof upload;
  }
  const chips = chipsAction;
  const locked = busy !== null;

  if (booting) return <p className="text-muted" role="status">Opening your conversation with Ana…</p>;
  if (bootError) return (
    <div>
      <p className="rounded-xl border border-danger-fg bg-danger-bg px-4 py-3 font-semibold text-danger-fg" role="alert">{bootError}</p>
      <a href={window.location.pathname} className={`mt-4 ${btnSecondary}`}>Start over</a>
    </div>
  );

  return (
    <LanguageProvider value={language}>
    <div ref={gridRef} className="grid gap-5 lg:grid-cols-5 lg:items-start">
      <section aria-labelledby="ana-h" lang={uiLanguage(language)} style={{ "--panel-max": panelMax } as CSSProperties}
        className="arena-sheet ana-panel flex min-w-0 flex-col p-4 lg:sticky lg:top-4 lg:col-span-2 lg:max-h-(--panel-max)">
        <header className="ana-panel-header flex items-center gap-3 pb-3">
          <Avatar />
          <h1 id="ana-h" className="font-display text-xl font-bold leading-tight">Ana — {t("mentor")}</h1>
        </header>
        {usingFixtures && <p className="mt-3 rounded-lg border-2 border-warn-line bg-warn-bg px-3 py-2 text-sm font-semibold text-warn-fg" role="note">{t("fixtures_note")}</p>}
        {modelDown && (
          <p className="mt-3 flex items-start gap-2 rounded-lg border-2 border-warn-line bg-warn-bg px-3 py-2 font-semibold text-warn-fg" role="status">
            <Icon name="alert" size={20} className="mt-0.5" />{t("model_down")}
          </p>
        )}

        {/* `relative` matters: visually hidden inputs and labels are positioned absolutely. Without it they are laid out
            far down the page, and focusing one (picking a rating) scrolls the whole page there. */}
        <div ref={scrollRef} role="region" aria-label={t("messages")} tabIndex={0} className="relative mt-4 min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
          <ol aria-live="polite" aria-relevant="additions" aria-label={t("conversation")} className="flex flex-col gap-3">
            {messages.map((m, i) => <Bubble key={i} message={m} />)}
          </ol>

          <div className="mt-4 flex flex-col gap-3">
            {/* Cards stay in place, disabled, while a request is in flight: if it fails, nothing the student entered is lost. */}
            {upload && (
              <MaterialsCard slots={upload.slots ?? [{ prerequisite_id: upload.prerequisite_id, prerequisite: upload.prerequisite, reason: upload.reason }]}
                goal={board.goal ?? ""} disabled={locked} uploading={uploading} onUploading={setUploading}
                onSubmit={(pairs) => send({ event: { type: "chip_selected", chip: "materials", value: pairs.map(([id, course]) => `${id}:${course}`).join(",") } })} />
            )}
            {ask && (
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
            {open && (
              <OpenQuestionCard key={open.prerequisite_id} payload={open} disabled={locked}
                onSubmit={(text) => send({ event: { type: "chip_selected",
                  chip: open.kind === "study_languages" ? "study_languages" : "open_answer", value: text } })} />
            )}
            {chipsExtra.groups && chipsExtra.submit && (
              <RatingCard key={chipsExtra.groups.map((g) => g.id).join()} groups={chipsExtra.groups} submit={chipsExtra.submit} disabled={locked}
                onSubmit={(value) => send({ event: { type: "chip_selected", chip: chipsExtra.submit!.chip, value } })} />
            )}
            {chips && chips.length > 0 && (
              <div role="group" aria-label={t("quick_replies")} className="flex flex-wrap gap-2">
                {chips.map((c) => (
                  <button key={`${c.chip}-${c.value}-${c.prerequisite_id ?? ""}`} type="button" disabled={locked || uploading} className={btnSecondary} onClick={() => sendChip(c)}>{c.label}</button>
                ))}
              </div>
            )}
            {busy && <Typing busy={busy} slow={slow} wait={wait} onRetry={() => { const last = lastRun.current; if (last) void run(last.op, last.kind, true); }} />}
            {failure && (
              <div role="alert" className="rounded-xl border-2 border-danger-fg bg-danger-bg px-4 py-3 text-danger-fg">
                <p className="font-semibold">{failure.message}</p>
                <button type="button" onClick={failure.retry} className={`mt-2 ${btnPrimary}`}>{t("retry")}</button>
              </div>
            )}
          </div>
          <div ref={endRef} />
        </div>

        {open?.kind !== "study_languages" && <form onSubmit={composer} className="ana-composer relative mt-3 border-t border-line pt-2">
          <label htmlFor="ana-message" className="sr-only">{t("message_ana")}</label>
          <p id="ana-hint" className="sr-only">{t("enter_hint")}</p>
          <div className="mt-2 flex items-end gap-2">
            <textarea id="ana-message" aria-describedby="ana-hint" rows={open ? 1 : 2} value={draft} disabled={locked} maxLength={2000} dir="auto" placeholder={t("write_here")}
              onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} className={field} />
            <button type="submit" disabled={locked || uploading || !draft.trim()} className={`arena-action ${btnPrimary}`}>{t("send")}</button>
          </div>
        </form>}
      </section>

      <div className="arena-sheet min-w-0 p-4 sm:p-6 lg:col-span-3"><StudentFile board={board} stage={stage} /></div>
    </div>
    </LanguageProvider>
  );
}
