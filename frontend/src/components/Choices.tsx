// Labelled checkbox group with an optional free-text "Other" entry.
import { useId } from "react";

interface Props {
  /** id of the <fieldset>, so a form can move focus to the first control when the group is invalid. */
  id?: string;
  legend: string;
  hint?: string;
  options: readonly string[];
  selected: string[];
  onChange: (next: string[]) => void;
  /** Optional exclusive option such as "None" (clears the others when chosen). */
  exclusive?: { value: string; label: string };
  otherText: string;
  onOtherText: (v: string) => void;
  otherLabel: string;
  error?: string;
  errorId?: string;
}

export function Choices({ id: groupId, legend, hint, options, selected, onChange, exclusive, otherText, onOtherText, otherLabel, error, errorId }: Props) {
  const uid = useId();
  const toggle = (v: string) => {
    if (exclusive && v === exclusive.value) return onChange(selected.includes(v) ? [] : [v]);
    const without = selected.filter((s) => s !== v && s !== exclusive?.value);
    onChange(selected.includes(v) ? without : [...without, v]);
  };
  const noneChosen = exclusive ? selected.includes(exclusive.value) : false;

  return (
    <fieldset id={groupId} aria-describedby={error ? errorId : undefined}>
      <legend className="text-base font-semibold">{legend}</legend>
      {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {[...options.map((o) => ({ value: o, label: o })), ...(exclusive ? [exclusive] : [])].map((o) => {
          const id = `${uid}-${o.value}`;
          const checked = selected.includes(o.value);
          return (
            <div key={o.value}>
              <input id={id} type="checkbox" className="peer sr-only" checked={checked} onChange={() => toggle(o.value)} />
              <label
                htmlFor={id}
                className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus ${
                  checked ? "border-primary bg-primary-soft text-ink" : "border-line bg-surface text-ink hover:bg-primary-soft"
                }`}
              >
                <span aria-hidden="true" className={`flex h-4 w-4 items-center justify-center rounded border-2 border-line text-xs font-black leading-none ${checked ? "bg-primary text-primary-fg" : "bg-surface"}`}>
                  {checked ? "✓" : ""}
                </span>
                {o.label}
              </label>
            </div>
          );
        })}
      </div>
      <div className="mt-3 max-w-sm">
        <label htmlFor={`${uid}-other`} className="text-sm font-medium">{otherLabel} <span className="font-normal text-muted">(separate with commas)</span></label>
        <input
          id={`${uid}-other`}
          type="text"
          name={`${uid}-other`}
          autoComplete="off"
          spellCheck={false}
          value={otherText}
          disabled={noneChosen}
          onChange={(e) => onOtherText(e.target.value)}
          placeholder="e.g. Rust, Swedish…"
          className="mt-1 w-full rounded-md border border-line bg-surface px-3 py-2 disabled:opacity-60"
        />
      </div>
      {error && <p id={errorId} className="mt-2 rounded-md bg-danger-bg px-3 py-2 text-sm font-semibold text-danger-fg">{error}</p>}
    </fieldset>
  );
}
