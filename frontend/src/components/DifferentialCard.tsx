// Ana's differential diagnosis on the board. During the checks: the possible explanations and which one is tested next.
// After them, the statuses appear one by one, each with the student's own answers behind it. Code decides them.
// A status is always shown as a word and an icon, never as a colour alone.
import type { Differential, HypothesisRow, HypothesisStatus, NotesWithDifferential, Stage } from "../api/differential";
import { dxLanguage, dxText } from "../lib/differentialText";
import { mainEntry, useReveal } from "../lib/useReveal";
import { h2, panel } from "../lib/ui";
import { Icon, type IconName } from "./Icon";
import { inline } from "./Markdown";

export { DecidingEvidence } from "./DecidingEvidence";  // one import line where both are used

// Neutral colours on purpose: green and amber mean "demonstrated" and "needs practice" everywhere else.
const STATUS: Record<HypothesisStatus, { icon: IconName; chip: string }> = {
  open: { icon: "circle", chip: "border-dashed border-control bg-surface text-ink" },
  likely: { icon: "alert", chip: "border-primary bg-primary-soft text-primary" },
  ruled_out: { icon: "check", chip: "border-idle-line bg-idle-bg text-idle-fg" },
};

function Row({ row, entry, revealed }: { row: HypothesisRow; entry: Differential; revealed: boolean }) {
  const t = dxText(entry.language);
  const status = revealed ? row.status : null;
  if (!status) {
    const testing = entry.testing === row.id;
    return (
      <li data-hypothesis={row.id} className={`border-l-4 pl-3 ${testing ? "border-primary" : "border-line"}`}>
        <p className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <strong>{t(row.id)}</strong>
          {testing && (
            <span className="inline-flex items-center gap-1 rounded-full border-2 border-dashed border-primary bg-surface px-2.5 text-sm font-bold text-primary">
              <Icon name="help" size={14} />{t("testing")}
            </span>
          )}
        </p>
      </li>
    );
  }
  const look = STATUS[status];
  const out = status === "ruled_out";
  // The first two answers are the ones that decide. "Not enough evidence" is about all of them, so it quotes none.
  const cited: Stage[] = status === "open" || row.id === "insufficient" ? [] : (out ? row.against : row.supports).slice(0, 2);
  const quotes = cited.flatMap((stage) => entry.answers[stage] ? [{ stage, ...entry.answers[stage] }] : []);
  return (
    // The key makes this a new element when the status appears, so it rises once (index.css). Not with reduced motion.
    <li key="revealed" data-hypothesis={row.id} data-status={status}
      className={`border-l-4 pl-3 motion-safe:animate-[screen-in_400ms_ease-out] ${status === "likely" ? "border-primary" : "border-line"}`}>
      <p className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        {out ? <s className="text-muted decoration-2">{t(row.id)}</s> : <strong>{t(row.id)}</strong>}
        <span className={`inline-flex items-center gap-1 rounded-full border-2 px-2.5 text-sm font-bold ${look.chip}`}>
          <Icon name={look.icon} size={14} />{t(status)}
        </span>
      </p>
      {quotes.length > 0 && (
        <p className="text-sm text-muted [overflow-wrap:anywhere]">
          {t("because")}{" "}
          {quotes.map((q, i) => (
            <span key={q.stage}>
              {i > 0 && " · "}{t("your_answer")} <q lang={q.language} className="text-ink">{q.student_answer}</q> ({t(q.result)})
            </span>
          ))}
        </p>
      )}
      {row.text && <p className="text-sm" dir="auto">{inline(row.text)}</p>}
    </li>
  );
}

function Rows({ entry, shown }: { entry: Differential; shown: number }) {
  return (
    <ul className="mt-2 flex flex-col gap-2">
      {entry.hypotheses.map((row, i) => <Row key={row.id} row={row} entry={entry} revealed={i < shown} />)}
    </ul>
  );
}

export function DifferentialCard({ notes }: { notes: NotesWithDifferential }) {
  const entries = notes?.differential ?? [];
  const { shown, done } = useReveal(entries);
  const main = mainEntry(entries);
  if (!main) return null;
  const t = dxText(main.language);
  return (
    <section aria-labelledby="dx-h" lang={dxLanguage(main.language)} className={`${panel} !p-4`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id="dx-h" className={`${h2} !text-lg`}>{t("title")}{entries.length > 1 && `: ${main.subject}`}</h2>
        <p className="text-sm text-muted">{t(main.hypotheses.some((h) => h.status) ? "hint" : "later")}</p>
      </div>
      <div aria-live="polite"><Rows key={main.prerequisite_id} entry={main} shown={shown} /></div>
      {done && entries.filter((e) => e !== main).map((e) => (
        <details key={e.prerequisite_id} className="mt-3 border-t border-line pt-2">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">{t("earlier", { name: e.subject })}</summary>
          <Rows entry={e} shown={e.hypotheses.length} />
        </details>
      ))}
    </section>
  );
}
