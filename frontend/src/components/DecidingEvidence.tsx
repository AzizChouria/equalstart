// The deciding evidence of the diagnosis: two graded answers on the same skill, one right and one wrong, side by side.
// Shown after the last status is revealed, and only when code found such a pair. The course page is there only when its text really contains the term.
import type { Differential, NotesWithDifferential, Stage } from "../api/differential";
import { dxLanguage, dxText, type DxKey } from "../lib/differentialText";
import { useReveal } from "../lib/useReveal";
import { h2, panel } from "../lib/ui";
import { Icon } from "./Icon";
import { PageSource } from "./PageSource";

function Side({ entry, stage }: { entry: Differential; stage: Stage }) {
  const t = dxText(entry.language);
  const answer = entry.answers[stage];
  if (!answer) return null;
  const right = answer.result === "right";
  const label = stage === "foundation" && entry.bridge
    ? t("in_foundation_bridge", { language: t(`lang_${answer.language}` as DxKey) }) : t(`in_${stage}`);
  return (
    <div className={`rounded-xl border-2 p-3 ${right ? "border-ok-line bg-ok-bg text-ok-fg" : "border-warn-line bg-warn-bg text-warn-fg"}`}>
      <dt className="flex flex-wrap items-center gap-x-2 font-bold">
        <Icon name={right ? "check" : "alert"} size={18} />{label}: {t(answer.result)}
      </dt>
      <dd className="mt-1 [overflow-wrap:anywhere]">{t("your_answer")} <q lang={answer.language}>{answer.student_answer}</q></dd>
    </div>
  );
}

export function DecidingEvidence({ notes }: { notes: NotesWithDifferential }) {
  const entries = notes?.differential ?? [];
  const { done } = useReveal(entries);  // in step with the rows of DifferentialCard
  return done && entries.map((entry) => {
    const pair = entry.contrast;
    if (!pair) return null;
    const t = dxText(entry.language), heading = `deciding-${entry.prerequisite_id}`;
    return (
      <section key={entry.prerequisite_id} aria-labelledby={heading} lang={dxLanguage(entry.language)} className={`${panel} !p-4 motion-safe:animate-[screen-in_400ms_ease-out]`}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h2 id={heading} className={`${h2} !text-lg`}>{t("deciding")}: {entry.subject}</h2>
          <p className="text-sm text-muted">{t("deciding_hint")}</p>
        </div>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2">
          <Side entry={entry} stage={pair.right} />
          <Side entry={entry} stage={pair.wrong} />
        </dl>
        <p className="mt-3 font-semibold" dir="auto">{pair.conclusion}</p>
        {pair.page && pair.term && (
          <PageSource title={t("page", { term: pair.term, title: pair.page.title })} courseId={pair.page.course_id} evidence={pair.page.evidence} />
        )}
      </section>
    );
  });
}
