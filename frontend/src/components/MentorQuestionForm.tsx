// A mentor check question: radio choices, "Submit answer" and "I don't know yet" (sends choice: null).
// The component never learns whether an answer is right; correctness is shown only by the server's own summary.
import { useState } from "react";
import type { MentorQuestionPayload } from "../api/ana-extensions";

type MentorCheckQuestion = MentorQuestionPayload["question"];
import { useT } from "../lib/i18n";
import { btnPrimary, btnSecondary } from "../lib/ui";

interface Props {
  question: MentorCheckQuestion;
  heading?: string;
  busy: boolean;
  /** choice index, or null for "I don't know yet". */
  onSubmit: (choice: number | null) => void;
}

export function MentorQuestionForm({ question, heading, busy, onSubmit }: Props) {
  const t = useT();
  const [choice, setChoice] = useState<number | null>(null);
  return (
    <form className="mt-5" onSubmit={(event) => { event.preventDefault(); if (choice !== null) onSubmit(choice); }}>
      {heading && <h3 className="font-semibold">{heading}</h3>}
      <fieldset disabled={busy} className="mt-3">
        <legend lang={question.language}>{question.prompt}</legend>
        <div className="mt-3 flex flex-col gap-2">
          {question.choices.map((label, index) => (
            <label key={label} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-control px-3">
              <input type="radio" name={`mentor-choice-${question.id}`} checked={choice === index} onChange={() => setChoice(index)} />
              <span lang={question.language}>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-4 flex flex-wrap gap-2">
        <button className={btnPrimary} disabled={busy || choice === null} type="submit">{busy ? t("saving") : t("submit")}</button>
        <button className={btnSecondary} disabled={busy} type="button" onClick={() => onSubmit(null)}>{t("idk")}</button>
      </div>
    </form>
  );
}
