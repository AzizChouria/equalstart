// The answer control for a question: radio cards for choices, a numeric/text box otherwise.
import { useId, type Ref } from "react";
import type { CourseQuestion } from "../api/course-types";
import { field } from "../lib/ui";
import { inline } from "./Markdown";

/** Backend grades "A" or the full choice text; send the leading letter when the choice is lettered ("A. …"). */
export const choiceValue = (c: string) => (/^[A-Z]\.\s/.test(c) ? c[0] : c);

interface Props {
  question: CourseQuestion;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  error?: string | null;
  inputRef?: Ref<HTMLInputElement>;
}

export function AnswerInput({ question, value, onChange, disabled, error, inputRef }: Props) {
  const uid = useId();
  const errId = `${uid}-err`;
  return (
    <div>
      {question.answer_format === "choice" && question.choices ? (
        <fieldset disabled={disabled} aria-describedby={error ? errId : undefined}>
          <legend className="font-semibold">Your answer</legend>
          <div className="mt-2 flex flex-col gap-2">
            {question.choices.map((c, i) => (
              <label
                key={c}
                className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border-2 px-4 py-2.5 transition-colors duration-150 has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus ${
                  value === choiceValue(c) ? "border-primary bg-primary-soft" : "border-control hover:bg-primary-soft"
                }`}
              >
                <input
                  ref={i === 0 ? inputRef : undefined}
                  className="sr-only"
                  type="radio"
                  name={`${uid}-choice`}
                  value={choiceValue(c)}
                  checked={value === choiceValue(c)}
                  onChange={() => onChange(choiceValue(c))}
                />
                {/^[A-Z]\.\s/.test(c) ? (
                  <>
                    <span aria-hidden="true" className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-b-4 font-mono text-sm font-bold ${value === choiceValue(c) ? "border-primary bg-primary text-primary-fg" : "border-control bg-surface"}`}>{c[0]}</span>
                    <span lang={question.lang}><span className="sr-only">{c[0]}. </span>{inline(c.slice(3))}</span>
                  </>
                ) : <span lang={question.lang}>{inline(c)}</span>}
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <>
          <label htmlFor={`${uid}-ans`} className="font-semibold">Your answer{question.answer_format === "number" ? " (a number)" : ""}</label>
          <input
            ref={inputRef}
            id={`${uid}-ans`}
            name="answer"
            autoComplete="off"
            spellCheck={false}
            type="text"
            inputMode={question.answer_format === "number" ? "decimal" : "text"}
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errId : undefined}
            className={`mt-1 block !w-40 ${field}`}
          />
        </>
      )}
      {error && <p id={errId} className="mt-2 text-sm font-semibold text-danger-fg" role="alert">{error}</p>}
    </div>
  );
}
