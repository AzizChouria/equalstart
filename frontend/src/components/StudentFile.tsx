// The "Student file": the right-hand board of the Ana screen. It is only ever updated by Ana's ui_actions
// (prerequisites, graph, finding, roadmap, module) and reuses the readiness components.
import { useEffect, useState } from "react";
import type { AnaNotes as Notes, BoardSnapshot, FindingWithTopic, GraphPayload, OpenReading, PdfRef, RichRoadmap } from "../api/ana-extensions";
import type { AnaResponse } from "../api/types";
import { getCourse, getModule, getStudent } from "../api/client";
import type { CourseConcept, ModuleResponse } from "../api/course-types";
import { Learn } from "../screens/Learn";
import { describeError } from "../lib/errors";
import { useT } from "../lib/i18n";
import { h2, panel } from "../lib/ui";
import { AnaNotes, OpenReadings } from "./AnaNotes";
import { DecidingEvidence, DifferentialCard } from "./DifferentialCard";
import { Checkpoint } from "./Checkpoint";
import { Icon } from "./Icon";
import { Markdown } from "./Markdown";
import { PageSource } from "./PageSource";
import { PrerequisiteCard } from "./PrerequisiteCard";
import { ReadinessGraph } from "./ReadinessGraph";
import { TermBridge } from "./TermBridge";

/** Everything the board shows, accumulated from ui_actions. */
export interface Board {
  goal: string | null;
  prerequisites: BoardSnapshot["prerequisites"];
  graph: GraphPayload | null;
  finding: FindingWithTopic | null;
  roadmap: RichRoadmap | null;
  moduleId: string | null;
  notes: Notes | null;
  openReadings: OpenReading[];
}
type AnaStage = AnaResponse["stage"];
export const EMPTY_BOARD: Board = { goal: null, prerequisites: [], graph: null, finding: null, roadmap: null, moduleId: null, notes: null, openReadings: [] };

const GAP_KEY = { terminology: "g_terminology", concept: "g_concept", mixed: "g_mixed", uncertain: "g_not_sure" } as const;

/** Small finding card: gap type as a text badge, the detail, and the evidence it rests on. */
export function FindingCard({ finding, stage, graph }: { finding: FindingWithTopic | null; stage: AnaStage; graph: Board["graph"] }) {
  const t = useT();
  /** "Foundation question: right", built here so it is in the student's language (the server sends the English text). */
  const observed = (e: FindingWithTopic["evidence"][number]) => {
    const kind = `q_${e.question_id}` as const;
    const { correct } = e as { correct?: boolean };  // sent for the mentor's evidence; the course-first evidence has none
    return kind in EN_KINDS && typeof correct === "boolean" ? `${t(kind as "q_foundation")}: ${t(correct ? "result_right" : "result_not_right").toLowerCase()}` : e.observation;
  };
  let badge: string; let title: string; let subtitle: string | null = null; let detail: string | null = null; let evidence: FindingWithTopic["evidence"] = [];
  if (finding) {
    const notation = Array.isArray(finding.detail) && finding.detail.includes("notation");
    badge = t(GAP_KEY[finding.gap_type]) + (notation ? t("g_notation_suffix") : "");
    title = finding.label;  // the prerequisite that was checked (e.g. "Calculus"), not the goal
    subtitle = finding.topic ?? null;
    detail = notation ? t("notation_note") : null;
    evidence = finding.evidence;
  } else {
    const nodes = graph?.nodes ?? [];
    const noGap = nodes.some((n) => n.state === "demonstrated") && !nodes.some((n) => n.state === "needs_practice");
    badge = noGap ? t("no_gap_badge") : t("g_not_sure");
    title = noGap ? t("no_gap_title") : t("thin_title");
    if (stage === "diagnosis" || stage === "prescription") detail = noGap ? null : t("thin_note");
  }
  return (
    <section aria-labelledby="finding-h" className="rounded-xl border-2 border-primary bg-primary-soft p-4">
      <h2 id="finding-h" className={`${h2} !text-lg`}>{t("checks_show")}</h2>
      <p className="mt-2 flex flex-wrap items-center gap-2 font-semibold">
        <span className="inline-flex items-center gap-1 rounded-full border-2 border-primary bg-surface px-3 py-0.5 text-sm font-bold text-primary">
          <Icon name="info" size={14} />{badge}
        </span>
        <span>{title}</span>
      </p>
      {subtitle && <p className="mt-1 text-sm text-muted">{t("skill_checked", { topic: subtitle })}</p>}
      {detail && <p className="mt-1 text-sm">{detail}</p>}
      {(graph?.nodes ?? []).filter((n) => n.history).map((n) => (
        <p key={n.id} className="mt-2 flex items-start gap-1 text-sm font-semibold">
          <Icon name="check" size={16} className="mt-0.5" />{t("since_then", { name: n.label })}
        </p>
      ))}
      {evidence.length > 0 && (
        <>
          <p className="mt-3 text-sm text-muted">{t("based_on_colon")}</p>
          <ul className="mt-1 list-disc pl-5 text-sm">
            {evidence.map((e, i) => {
              const page = e as Partial<PdfRef>;  // present when the finding cites a PDF
              return (
                <li key={`${e.question_id}-${i}`}>
                  {observed(e)}
                  {page.pdf_page != null && page.excerpt && (
                    <PageSource title={t("from_pdf")} courseId={page.course_id}
                      evidence={{ pdf_page: page.pdf_page, source_slide: page.source_slide, excerpt: page.excerpt }} />
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

const SOURCE_KEY = { large: "plan_by_large", mid: "plan_by_mid", default: "plan_default" } as const;
/** The question kinds the server describes in English ("Foundation question: right"). */
const EN_KINDS = { q_foundation: 1, q_notation: 1, q_terminology: 1, q_transfer: 1, q_practice: 1, q_reassessment: 1 };

/** One plan item's body: why, first step, how Ana verifies it, the term bridge. Shared by the plan and the graph's side panel. */
function PlanItemBody({ item, roadmap }: { item: RichRoadmap["items"][number]; roadmap: RichRoadmap }) {
  const t = useT();
  if (item.skill_checked) {
    return (
      <div className="mt-2 space-y-1 text-sm">
        <p className="font-semibold text-primary">{item.skill_checked}</p>
        {item.first_step_md && <Markdown text={item.first_step_md} />}
        <TermBridge pairs={item.term_bridge} />
      </div>
    );
  }
  return (
    <>
      <div className="mt-2 text-sm"><Markdown text={item.why_md} /></div>
      {item.first_step_md && <div className="mt-2 text-sm"><strong>{t("plan_first")}</strong> <Markdown text={item.first_step_md} /></div>}
      {item.verify_md && <div className="mt-1 text-sm"><strong>{t("plan_verify")}</strong> <Markdown text={item.verify_md} /></div>}
      <TermBridge pairs={item.term_bridge} />
      {item.builds_on.length > 0 && (
        <p className="mt-2 text-sm text-muted">{t("builds_on", { names: item.builds_on.map((id) => roadmap.items.find((i) => i.concept_id === id)?.label ?? id).join(", ") })}</p>
      )}
    </>
  );
}

function RoadmapList({ roadmap }: { roadmap: RichRoadmap }) {
  const t = useT();
  const label = roadmap.source ? t(SOURCE_KEY[roadmap.source]) : roadmap.source_label;
  return (
    <section aria-labelledby="roadmap-h">
      <h2 id="roadmap-h" className={h2}>{roadmap.goal ? t("plan_for", { goal: roadmap.goal }) : t("plan_title")}</h2>
      {label && (
        <p className="mt-2 inline-block rounded-full border-2 border-idle-line bg-idle-bg px-3 py-0.5 text-sm font-bold text-idle-fg" data-testid="plan-source">
          {label}
        </p>
      )}
      <ol className="mt-3 flex flex-col gap-3">
        {roadmap.items.map((item) => (
          <li key={item.concept_id} className={`${panel} !p-4`}>
            <h3 className="font-display font-bold"><span className="mr-2 rounded-full bg-band px-2 py-0.5 text-sm text-band-fg">{item.order}</span>{item.label}</h3>
            <PlanItemBody item={item} roadmap={roadmap} />
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The existing learning module, loaded from the module id Ana sent. */
function ModulePanel({ moduleId }: { moduleId: string }) {
  const t = useT();
  const [state, setState] = useState<{ module: ModuleResponse; concept: CourseConcept | undefined } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const module = await getModule(moduleId);
        const student = await getStudent(module.student_id, { courseId: "", profile: { background: "", programmingLanguages: [], spokenLanguages: [], explanationLang: "en" } });
        const course = await getCourse(student.course_id);
        if (live) setState({ module, concept: course.concepts.find((c) => c.id === module.concept_id) });
      } catch (e) { if (live) setError(describeError(e)); }
    })();
    return () => { live = false; };
  }, [moduleId]);
  if (error) return <p className="rounded-xl border border-danger-fg bg-danger-bg px-4 py-3 font-semibold text-danger-fg" role="alert">{error}</p>;
  if (!state) return <p className="text-muted" role="status">{t("opening_lesson")}</p>;
  return (
    <Learn key={moduleId} module={state.module} concept={state.concept}
      onModuleChange={(updated) => setState((s) => s && s.module.module_id === updated.module_id ? { ...s, module: updated } : s)} />
  );
}

interface Props { board: Board; stage: AnaStage }

export function StudentFile({ board, stage }: Props) {
  const t = useT();
  const nodes = board.graph?.nodes ?? [];
  const stateOf = (id: string) => nodes.find((n) => n.id === id);
  const empty = board.prerequisites.length === 0 && !board.graph && !board.finding && !board.roadmap && !board.moduleId;
  const afterChecks = ["diagnosis", "prescription", "first_dose", "done"].includes(stage);
  return (
    <section aria-labelledby="file-h" className="flex flex-col gap-5">
      <div>
        <h2 id="file-h" className={h2}>{t("student_file")}</h2>
        {board.goal && <p className="mt-1 text-muted">{t("goal_colon")} <strong>{board.goal}</strong></p>}
      </div>
      <Checkpoint nodes={nodes} />
      {empty && <p className="text-muted">{t("board_empty")}</p>}

      {!board.graph?.target && board.prerequisites.length > 0 && (
        <section aria-labelledby="prereq-h" className="skill-map skill-map-wide">
          <h2 id="prereq-h" className="arena-title text-2xl sm:text-3xl">{t("what_first")}</h2>
          {/* Decoration: every card below says its state in words. */}
          <div aria-hidden="true" className="skill-map-meter">
            {board.prerequisites.map((p) => {
              const state = stateOf(p.id)?.state ?? "not_assessed";
              return <span key={p.id} data-complete={state !== "not_assessed"} data-state={state} />;
            })}
          </div>
          <ul className="skill-route mt-4 grid gap-3 sm:grid-cols-2">
            {board.prerequisites.map((p) => {
              const node = stateOf(p.id);
              return (
                <PrerequisiteCard key={p.id} subject={p.subject} reason={p.reason} state={node?.state}
                  status={t(`state_${node?.state ?? "not_assessed"}`)}
                  note={node?.confidence ? t("confidence_of", { n: node.confidence }) : undefined} />
              );
            })}
          </ul>
        </section>
      )}

      {board.graph && board.graph.target && (
        <ReadinessGraph target={board.graph.target} headingId="ana-graph"
          targetMilestone={t("prereqs_checked", { done: nodes.filter((n) => n.state !== "not_assessed").length, total: nodes.length })}
          bring={board.graph.bring ? { priorLanguages: board.graph.bring.prior_languages, spokenLanguages: board.graph.bring.spoken_languages } : undefined}
          planItem={(id) => {
            const item = board.roadmap?.items.find((i) => i.concept_id === id);
            return item && board.roadmap ? <><h4 className="text-sm font-bold text-muted">{t("in_plan_step", { n: item.order })}</h4><PlanItemBody item={item} roadmap={board.roadmap} /></> : null;
          }}
          nodes={nodes.map((n) => ({
            id: n.id, label: n.label, state: n.state, confidence: n.confidence, gap: n.gap, detail: n.detail,
            answersRight: n.answers_right, answersTotal: n.answers_total, ratingDiffers: n.rating_differs,
            evidence: n.evidence, pdfRefs: n.pdf_refs, history: n.history,
            milestone: n.gap === undefined ? (n.confidence ? t("confidence_of", { n: n.confidence }) : t("no_rating_yet")) : undefined,
          }))} />
      )}

      {afterChecks && (board.finding || board.graph || board.notes) ? (
        <details className="rounded-xl border border-line px-4 py-3">
          <summary className="cursor-pointer font-semibold text-primary">{t("checks_show")}</summary>
          <div className="mt-3 grid gap-4">
            <FindingCard finding={board.finding} stage={stage} graph={board.graph} />
            <DifferentialCard notes={board.notes} />
            <DecidingEvidence notes={board.notes} />
            <OpenReadings readings={board.openReadings} />
            <OpenReadings readings={board.openReadings} />
          </div>
        </details>
      ) : board.notes && <AnaNotes notes={board.notes} />}
      {board.roadmap && <RoadmapList roadmap={board.roadmap} />}
      {board.moduleId && <ModulePanel moduleId={board.moduleId} />}
    </section>
  );
}
