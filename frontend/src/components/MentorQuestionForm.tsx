// A mentor check question: animated Readiness Studio answer tiles, "Submit answer" and "I don't know yet" (sends choice: null).
// The component never learns whether an answer is right; correctness is shown only by the server's own summary.
import { useState } from "react";
import type { MentorQuestionPayload } from "../api/ana-extensions";
import { useT } from "../lib/i18n";
import { btnPrimary, btnSecondary } from "../lib/ui";
import { Icon } from "./Icon";

type MentorCheckQuestion = MentorQuestionPayload["question"];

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
  const shortChoices = question.choices.every((label) => label.length < 24);
  return (
    <form className="arena-question" onSubmit={(event) => { event.preventDefault(); if (choice !== null) onSubmit(choice); }}>
      {heading && <h3 className="font-semibold">{heading}</h3>}
      <fieldset disabled={busy} className={`min-w-0 ${heading ? "mt-3" : ""}`}>
        <legend lang={question.language} className="max-w-full whitespace-pre-wrap break-words font-semibold">
          {question.prompt}
        </legend>
        <div className="arena-options mt-3" data-short={shortChoices}>
          {question.choices.map((label, index) => (
            <label key={label} className="arena-option" data-selected={choice === index}>
              <input
                className="sr-only"
                type="radio"
                name={`mentor-choice-${question.id}`}
                checked={choice === index}
                onChange={() => setChoice(index)}
              />
              <span className="arena-option-letter" aria-hidden="true">{"ABC"[index] ?? index + 1}</span>
              <span lang={question.language} className="min-w-0 whitespace-pre-wrap break-words">{label}</span>
              {choice === index && (
                <span className="arena-option-selected" aria-hidden="true">
                  <Icon name="check" size={15} />
                </span>
              )}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button className={`arena-action ${btnPrimary}`} disabled={busy || choice === null} type="submit">
          {busy ? t("saving") : t("submit")}
        </button>
        <button className={btnSecondary} disabled={busy} type="button" onClick={() => onSubmit(null)}>
          {t("idk")}
        </button>
      </div>
    </form>
  );
}
