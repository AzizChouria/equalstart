// The readiness graph: what you bring → prerequisites → goal, as three columns of real buttons.
// A prerequisite shows its state and any gap as TEXT with an icon (never colour alone), the student's self-rating when it
// disagrees with the check, and counts ("3 of 4 answers right"). Click or Enter opens a side panel with the finding,
// the evidence and the plan item. Used by the classic readiness plan (two columns, no detail) and by Ana's student file.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { GraphEvidence, GraphGap, PdfRef } from "../api/ana-extensions";
import { STATE_CLASS, STATE_ICON, type ConceptStateName } from "../lib/conceptState";
import { useT, type Translate } from "../lib/i18n";
import { h2 } from "../lib/ui";
import { Icon } from "./Icon";
import { PageSource } from "./PageSource";

export interface ReadinessNode {
  id: string;
  label: string;
  state: ConceptStateName;
  /** A free-text line under the state (classic plan). */
  milestone?: string;
  confidence?: number | null;
  gap?: GraphGap | null;
  detail?: string[];
  answersRight?: number;
  answersTotal?: number;
  ratingDiffers?: boolean;
  evidence?: GraphEvidence[];
  pdfRefs?: PdfRef[];
  /** What it was before the first lesson changed it. */
  history?: { was: GraphGap | null; detail: string[] } | null;
}

interface Props {
  nodes: ReadinessNode[];
  target: string;
  targetMilestone: string;
  headingId?: string;
  /** "What you bring": the first column. Omitted → two columns. */
  bring?: { priorLanguages: string[]; spokenLanguages: string[] };
  /** The plan item for a prerequisite, shown in its side panel. */
  planItem?: (id: string) => ReactNode;
}

const RESULT_KEY = { right: "result_right", "not right": "result_not_right", unsure: "result_unsure" } as const;

/** The same badge as the finding card: a text label with an icon, never colour alone. */
export function GapBadge({ gap, detail }: { gap: GraphGap; detail?: string[] }) {
  const t = useT();
  return (
    <span className="inline-flex items-center gap-1 rounded-full border-2 border-primary bg-surface px-2.5 py-0.5 text-sm font-bold text-primary">
      <Icon name="info" size={14} />{t(`g_${gap}`)}{detail?.includes("notation") ? t("g_notation_suffix") : ""}
    </span>
  );
}

/** "was: Terminology gap": kept on a node the first lesson moved to demonstrated. */
const historyText = (n: ReadinessNode, t: Translate) => !n.history?.was ? null
  : t("was_gap", { gap: n.history.was === "not_sure" ? t("g_not_sure") : t(`gaptext_${n.history.detail.includes("notation") ? "notation" : n.history.was}`) });
/** Questions asked in the first lesson, not in the check. */
const DOSE_PHASE: Record<string, "phase_practice" | "phase_reassessment"> = { practice: "phase_practice", reassessment: "phase_reassessment" };

const countText = (n: ReadinessNode, t: Translate) => n.answersTotal ? t((n.answersRight ?? 0) > 1 ? "answers_right" : "answers_right_one", { right: n.answersRight ?? 0, total: n.answersTotal }) : null;

function nodeLabel(n: ReadinessNode, t: Translate): string {
  return [n.label, t(`state_${n.state}`), n.gap === "not_sure" ? t("g_not_sure") : n.gap ? t(`gaptext_${n.gap}`) : null, countText(n, t),
    historyText(n, t), n.confidence ? t("confidence_of", { n: n.confidence }) : null, n.ratingDiffers ? t("self_rating_differs_aria") : null]
    .filter(Boolean).join(". ");
}

function Panel({ node, planItem, onClose, panelRef }: {
  node: ReadinessNode; planItem?: Props["planItem"]; onClose: () => void; panelRef: React.RefObject<HTMLElement | null>;
}) {
  const uid = useId();
  const t = useT();
  const plan = planItem?.(node.id);
  return (
    <aside ref={panelRef} tabIndex={-1} aria-labelledby={`${uid}-h`} className="rounded-xl border-2 border-primary bg-surface p-4"
      onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <div className="flex items-start justify-between gap-2">
        <h3 id={`${uid}-h`} className="font-display text-lg font-bold">{node.label}</h3>
        <button type="button" onClick={onClose} className="min-h-11 rounded-lg border-2 border-primary px-3 font-semibold text-primary">{t("close")}</button>
      </div>
      <p className="mt-1 flex flex-wrap items-center gap-2 text-sm font-semibold">
        <Icon name={STATE_ICON[node.state]} size={16} />{t(`state_${node.state}`)}
        {node.gap && <GapBadge gap={node.gap} detail={node.detail} />}
      </p>
      {node.gap && <p className="mt-2 text-sm">{t(`explain_${node.gap}`)}{node.detail?.includes("notation") ? ` ${t("notation_note")}` : ""}</p>}
      {!node.gap && node.state === "demonstrated" && (
        <p className="mt-2 text-sm">{node.history ? t("panel_fresh_right") : t("panel_check_showed")}</p>
      )}
      {historyText(node, t) && <p className="mt-1 text-sm text-muted">{historyText(node, t)}</p>}
      {node.state === "not_assessed" && !node.gap && <p className="mt-2 text-sm">{t("panel_not_checked")}</p>}
      {countText(node, t) && <p className="mt-2 text-sm font-semibold">{t("in_the_check", { count: countText(node, t)! })}</p>}
      {node.confidence && <p className="mt-1 text-sm">{t(node.ratingDiffers ? "panel_confidence_differs" : "panel_confidence", { n: node.confidence })}</p>}

      {node.evidence && node.evidence.length > 0 && (
        <section aria-label={t("evidence")} className="mt-3">
          <h4 className="text-sm font-bold text-muted">{t("based_on")}</h4>
          <ol className="mt-1 flex flex-col gap-2 text-sm">
            {node.evidence.map((e) => (
              <li key={e.question_id} className="rounded-lg border border-line p-2">
                {DOSE_PHASE[e.question_id] && <p className="mb-1 text-xs font-bold text-muted">{t(DOSE_PHASE[e.question_id])}</p>}
                <p lang={e.language}>{e.prompt}</p>
                <p className="mt-1"><span className="text-muted">{t("your_answer")}</span> <span lang={e.language}>{e.student_answer}</span></p>
                <p className="mt-0.5 flex items-center gap-1 font-semibold">
                  <Icon name={e.result === "right" ? "check" : e.result === "unsure" ? "help" : "alert"} size={14} />{t(RESULT_KEY[e.result])}
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}
      {node.pdfRefs && node.pdfRefs.length > 0 && (
        <section aria-label={t("from_pdf")} className="mt-3">
          {node.pdfRefs.map((r) => r.excerpt ? (
            <PageSource key={`${r.pdf_page}-${r.excerpt}`} title={t("from_pdf")} courseId={r.course_id}
              evidence={{ pdf_page: r.pdf_page, source_slide: r.source_slide, excerpt: r.excerpt }} />
          ) : <p key={r.pdf_page} className="mt-2 text-sm">{t("from_pdf")} · {t("pdf_page", { n: r.pdf_page })}</p>)}
        </section>
      )}
      {plan && <section aria-label={t("plan_for_prereq")} className="mt-3 border-t border-line pt-3">{plan}</section>}
    </aside>
  );
}

export function ReadinessGraph({ nodes, target, targetMilestone, headingId = "readiness-graph", bring, planItem }: Props) {
  const t = useT();
  const wrap = useRef<HTMLDivElement>(null);
  const bringRef = useRef<HTMLDivElement>(null);
  const goalRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const panelRef = useRef<HTMLElement | null>(null);
  const [lines, setLines] = useState<{ x1: number; y1: number; x2: number; y2: number }[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const hasDetail = nodes.some((n) => n.gap !== undefined || n.evidence !== undefined);
  const chosen = nodes.find((n) => n.id === selected) ?? null;

  /** Connectors are drawn from where the real elements are: bring → prerequisites → goal. */
  const measure = useCallback(() => {
    const box = wrap.current?.getBoundingClientRect();
    if (!box) return;
    const right = (el: Element | null) => { const r = el?.getBoundingClientRect(); return r ? { x: r.right - box.left, y: r.top + r.height / 2 - box.top } : null; };
    const left = (el: Element | null) => { const r = el?.getBoundingClientRect(); return r ? { x: r.left - box.left, y: r.top + r.height / 2 - box.top } : null; };
    const next: typeof lines = [];
    const goal = left(goalRef.current);
    for (const n of nodes) {
      const el = nodeRefs.current[n.id];
      const from = bring ? right(bringRef.current) : null, to = left(el), out = right(el);
      if (from && to) next.push({ x1: from.x, y1: from.y, x2: to.x, y2: to.y });
      if (out && goal) next.push({ x1: out.x, y1: out.y, x2: goal.x, y2: goal.y });
    }
    setLines(next);
  }, [nodes, bring]);
  useLayoutEffect(() => { measure(); }, [measure, selected]);
  useEffect(() => {
    const observer = new ResizeObserver(measure);
    if (wrap.current) observer.observe(wrap.current);
    return () => observer.disconnect();
  }, [measure]);

  const open = (id: string) => { setSelected(id); requestAnimationFrame(() => panelRef.current?.focus()); };
  const close = () => { const id = selected; setSelected(null); requestAnimationFrame(() => id && nodeRefs.current[id]?.focus()); };

  const nodeClass = (n: ReadinessNode) =>
    `block w-full rounded-lg border-2 px-3 py-2 text-left ${STATE_CLASS[n.state]} ${selected === n.id ? "outline outline-4 outline-offset-2 outline-primary" : ""}`;
  const nodeBody = (n: ReadinessNode) => (
    <>
      <span className="block text-sm font-bold leading-tight">{n.label}</span>
      <span className="mt-1 flex items-center gap-1 text-xs font-bold"><Icon name={STATE_ICON[n.state]} size={14} />{t(`state_${n.state}`)}</span>
      {historyText(n, t) && <span className="mt-1 block text-xs">{historyText(n, t)}</span>}
      {n.gap && <span className="mt-1 block"><GapBadge gap={n.gap} detail={n.detail} /></span>}
      {countText(n, t) && <span className="mt-1 block text-xs font-semibold">{countText(n, t)}</span>}
      {n.ratingDiffers && (
        <span className="mt-1 flex items-center gap-1 text-xs font-bold"><Icon name="alert" size={14} />{t("self_rating_differs")}</span>
      )}
      {n.confidence ? <span className="mt-1 block text-xs">{t("confidence_of", { n: n.confidence })}</span> : null}
      {n.milestone && <span className="mt-1 block border-t pt-1 text-xs">{n.milestone}</span>}
    </>
  );

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className={h2}>{t("graph_title")}</h2>
      <p className="mb-3 mt-2 text-muted">
        {bring ? t("graph_intro_bring") : t("graph_intro_two")} {t("graph_results_note")}{hasDetail ? ` ${t("graph_select")}` : ""}
      </p>
      <div className="flex flex-wrap items-start gap-4">
        <div ref={wrap} className="relative min-w-0 flex-[3_1_26rem]">
          <svg aria-hidden="true" focusable="false" className="pointer-events-none absolute inset-0 h-full w-full text-control">
            {lines.map((l, i) => (
              <path key={i} d={`M${l.x1},${l.y1} C${(l.x1 + l.x2) / 2},${l.y1} ${(l.x1 + l.x2) / 2},${l.y2} ${l.x2},${l.y2}`} fill="none" stroke="currentColor" strokeWidth="2" />
            ))}
          </svg>
          <div className={`relative grid items-center gap-x-8 ${bring ? "grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)]" : "grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]"}`}>
            {bring && (
              <div>
                <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-muted">{t("col_bring")}</h3>
                <div ref={bringRef} className="rounded-lg border-2 border-primary bg-primary-soft px-3 py-2 text-sm">
                  <p className="font-bold">{t("programming")}</p>
                  <p>{bring.priorLanguages.length ? bring.priorLanguages.join(", ") : t("none_yet")}</p>
                  <p className="mt-2 font-bold">{t("languages_you_speak")}</p>
                  <p>{bring.spokenLanguages.length ? bring.spokenLanguages.join(", ") : t("not_given")}</p>
                </div>
              </div>
            )}
            <div>
              <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-muted">{t("col_prereq")}</h3>
              <ul className="flex flex-col gap-3">
                {nodes.map((n) => (
                  <li key={n.id}>
                    {hasDetail ? (
                      <button type="button" ref={(el) => { nodeRefs.current[n.id] = el; }} aria-label={nodeLabel(n, t)} aria-expanded={selected === n.id}
                        onClick={() => (selected === n.id ? close() : open(n.id))} className={`${nodeClass(n)} cursor-pointer`}>
                        {nodeBody(n)}
                      </button>
                    ) : <div className={nodeClass(n)}>{nodeBody(n)}</div>}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-muted">{t("goal_label")}</h3>
              <div ref={goalRef} className="rounded-lg border-2 border-idle-line bg-idle-bg px-3 py-2 text-idle-fg">
                <p className="text-sm font-bold leading-tight">{target}</p>
                <p className="mt-1 text-xs">{targetMilestone}</p>
              </div>
            </div>
          </div>
        </div>
        {chosen && <div className="min-w-0 flex-[2_1_18rem]"><Panel node={chosen} planItem={planItem} onClose={close} panelRef={panelRef} /></div>}
      </div>
    </section>
  );
}
