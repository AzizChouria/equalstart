// What Ana is thinking, live: her working hypothesis, and how an AI read the student's own explanations.
// Neither is a result. Both say so in words, and neither uses the colours of graded states.
import type { AnaNotes as Notes, OpenReading } from "../api/ana-extensions";
import { useT, type UiKey } from "../lib/i18n";
import { h2, panel } from "../lib/ui";
import { Icon } from "./Icon";
import { inline } from "./Markdown";

export function AnaNotes({ notes }: { notes: Notes }) {
  const t = useT();
  const level = { low: 1, medium: 2, high: 3 }[notes.confidence];
  return (
    <section aria-labelledby="notes-h" aria-live="polite" className={`${panel} !p-4`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id="notes-h" className={`${h2} !text-lg`}>{t("notes")}</h2>
        <p className="text-sm text-muted">{t("notes_hint")}</p>
      </div>
      <p className="mt-2">{inline(notes.hypothesis)}</p>
      <p className="mt-2 flex items-center gap-2 text-sm font-semibold">
        <span>{t("notes_confidence")}: {t(notes.confidence)}</span>
        <span aria-hidden="true" className="inline-flex gap-1">
          {[1, 2, 3].map((n) => <span key={n} className={`h-2 w-5 rounded-full border border-control ${n <= level ? "bg-control" : ""}`} />)}
        </span>
      </p>
      {notes.next && (
        <p className="mt-1 text-sm">
          <span className="font-semibold">{t("notes_next")}: {t(`probe_${notes.next}` as UiKey)}.</span>{notes.why && <> {inline(notes.why)}</>}
        </p>
      )}
    </section>
  );
}

export function OpenReadings({ readings }: { readings: OpenReading[] }) {
  const t = useT();
  return (
    <>
      {readings.map((r) => (
        <section key={r.prerequisite_id} aria-label={t("ai_read_title", { name: r.subject })} className="rounded-2xl border-2 border-dashed border-control bg-surface p-4">
          <p className="inline-flex items-center gap-1 rounded-full border-2 border-dashed border-control px-2.5 py-0.5 text-sm font-bold">
            <Icon name="info" size={14} />{t("ai_read")}
          </p>
          <h2 className={`${h2} mt-2 !text-lg`}>{t("ai_read_title", { name: r.subject })}</h2>
          {r.understands_concept ? (
            <>
              <p className="mt-1 font-semibold">{t(`reading_${r.understands_concept}` as UiKey)}</p>
              {r.quote && <blockquote className="mt-1 border-l-4 border-control pl-3 text-sm [overflow-wrap:anywhere]" dir="auto">“{r.quote}”</blockquote>}
              {r.misconception && <p className="mt-2 text-sm"><span className="font-semibold">{t("misconception")}:</span> {inline(r.misconception)}</p>}
              {r.effect && <p className="mt-2 text-sm text-muted">{t(`effect_${r.effect}` as UiKey)}</p>}
            </>
          ) : <p className="mt-1 text-sm">{t("ai_unread")}</p>}
        </section>
      ))}
    </>
  );
}
