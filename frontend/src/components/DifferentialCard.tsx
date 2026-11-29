// Ana's differential diagnosis on the board: each possible explanation, its status, and the student's own answers behind it.
// Code decides the statuses from graded answers. A status is always shown as a word and an icon, never as a colour alone.
import type { Differential, HypothesisRow, HypothesisStatus, NotesWithDifferential, Stage } from "../api/differential";
import { dxLanguage, dxText } from "../lib/differentialText";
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

function Row({ row, entry }: { row: HypothesisRow; entry: Differential }) {
  const t = dxText(entry.language);
  const look = STATUS[row.status];
  const out = row.status === "ruled_out";
  // The first two answers are the ones that decide. "Not enough evidence" is about all of them, so it quotes none.
  const cited: Stage[] = row.status === "open" || row.id === "insufficient" ? [] : (out ? row.against : row.supports).slice(0, 2);
  const quotes = cited.flatMap((stage) => entry.answers[stage] ? [{ stage, ...entry.answers[stage] }] : []);
  return (
    <li data-hypothesis={row.id} data-status={row.status}
      className={`border-l-4 pl-3 motion-safe:transition-colors motion-safe:duration-500 ${row.status === "likely" ? "border-primary" : "border-line"}`}>
      <p className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        {out ? <s className="text-muted decoration-2">{t(row.id)}</s> : <strong>{t(row.id)}</strong>}
        <span className={`inline-flex items-center gap-1 rounded-full border-2 px-2.5 text-sm font-bold motion-safe:transition-colors motion-safe:duration-500 ${look.chip}`}>
          <Icon name={look.icon} size={14} />{t(row.status)}
        </span>
      </p>
      {row.status !== "open" && (
        // The key restarts the short rise (index.css) when the status changes. With reduced motion there is none.
        <div key={row.status} className="text-sm motion-safe:animate-[screen-in_220ms_ease-out]" data-change>
          {quotes.length > 0 && (
            <p className="text-muted [overflow-wrap:anywhere]">
              {t("because")}{" "}
              {quotes.map((q, i) => (
                <span key={q.stage}>
                  {i > 0 && " · "}{t("your_answer")} {q.student_answer === null ? `(${t("hidden")})` : <q lang={q.language} className="text-ink">{q.student_answer}</q>} ({t(q.result)})
                </span>
              ))}
            </p>
          )}
          {row.text && <p dir="auto">{inline(row.text)}</p>}
        </div>
      )}
    </li>
  );
}

function Rows({ entry }: { entry: Differential }) {
  return <ul className="mt-2 flex flex-col gap-2">{entry.hypotheses.map((row) => <Row key={row.id} row={row} entry={entry} />)}</ul>;
}

export function DifferentialCard({ notes }: { notes: NotesWithDifferential }) {
  const entries = notes?.differential ?? [];
  if (entries.length === 0) return null;
  // After the checks, the one that decides the diagnosis comes first. During them, the latest one does.
  const latest = entries[entries.length - 1];
  const main = entries.find((e) => e.contrast)
    ?? (latest.finished ? entries.find((e) => e.hypotheses.some((h) => h.status === "likely" && h.id !== "insufficient")) : undefined) ?? latest;
  const t = dxText(main.language);
  return (
    <section aria-labelledby="dx-h" lang={dxLanguage(main.language)} className={`${panel} !p-4`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id="dx-h" className={`${h2} !text-lg`}>{t("title")}{entries.length > 1 && `: ${main.subject}`}</h2>
        <p className="text-sm text-muted">{t("hint")}</p>
      </div>
      <div aria-live="polite"><Rows key={main.prerequisite_id} entry={main} /></div>
      {entries.filter((e) => e !== main).map((e) => (
        <details key={e.prerequisite_id} className="mt-3 border-t border-line pt-2">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">{t("earlier", { name: e.subject })}</summary>
          <Rows entry={e} />
        </details>
      ))}
    </section>
  );
}
