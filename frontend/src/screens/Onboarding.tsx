// Step 1: who is the student? Answers stay in app state until the course exists.
import { useId, useState, type FormEvent } from "react";
import { Choices } from "../components/Choices";
import { EXPLANATION_OPTIONS, PROGRAMMING_OPTIONS, SPOKEN_OPTIONS, type Profile } from "../lib/profile";
import { usePrefs } from "../lib/prefs";
import { btnPrimary, field, h1, lead, panel } from "../lib/ui";
import { Icon } from "../components/Icon";

/** Default explanation language from the browser's preferred languages (de/fr/ar/en), else English. */
function browserLang(): Profile["explanationLang"] {
  for (const l of navigator.languages ?? []) {
    const code = l.toLowerCase().split("-")[0];
    if (code === "de" || code === "fr" || code === "ar" || code === "en") return code;
  }
  return "en";
}

const splitOther = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

interface Props {
  initial: Profile | null;
  onDone: (p: Profile) => void;
  courseTitle?: string;
}

export function Onboarding({ initial, onDone, courseTitle }: Props) {
  const uid = useId();
  const { announce } = usePrefs();
  const [background, setBackground] = useState(initial?.background ?? "");
  const [prog, setProg] = useState<string[]>(initial?.programmingLanguages.filter((l) => l === "none" || (PROGRAMMING_OPTIONS as readonly string[]).includes(l)) ?? []);
  const [progOther, setProgOther] = useState(
    initial?.programmingLanguages.filter((l) => l !== "none" && !(PROGRAMMING_OPTIONS as readonly string[]).includes(l)).join(", ") ?? "",
  );
  const [spoken, setSpoken] = useState<string[]>(initial?.spokenLanguages.filter((l) => (SPOKEN_OPTIONS as readonly string[]).includes(l)) ?? []);
  const [spokenOther, setSpokenOther] = useState(
    initial?.spokenLanguages.filter((l) => !(SPOKEN_OPTIONS as readonly string[]).includes(l)).join(", ") ?? "",
  );
  const [lang, setLang] = useState<Profile["explanationLang"]>(initial?.explanationLang ?? browserLang());
  const [errors, setErrors] = useState<{ prog?: string; spoken?: string }>({});

  function submit(e: FormEvent) {
    e.preventDefault();
    const programmingLanguages = prog.includes("none") ? ["none"] : [...prog, ...splitOther(progOther)];
    const spokenLanguages = [...spoken, ...splitOther(spokenOther)];
    const next: typeof errors = {};
    if (programmingLanguages.length === 0) next.prog = "Choose at least one option, or “None yet”.";
    if (spokenLanguages.length === 0) next.spoken = "Choose at least one language you speak.";
    setErrors(next);
    if (next.prog || next.spoken) {
      announce(`Please fix ${Object.keys(next).length} problem${Object.keys(next).length > 1 ? "s" : ""} in the form.`, "assertive");
      // Move focus to the first invalid group so keyboard and screen-reader users land on the problem.
      const first = next.prog ? `${uid}-prog` : `${uid}-spoken`;
      document.getElementById(first)?.querySelector<HTMLInputElement>("input")?.focus();
      return;
    }
    onDone({ background: background.trim(), programmingLanguages, spokenLanguages, explanationLang: lang });
  }

  return (
    <section aria-labelledby={`${uid}-h`} className="grid gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:items-start">
      <div className="lg:sticky lg:top-8">
        <h1 id={`${uid}-h`} className={h1}>Start from what you already know</h1>
        <p className={lead}>
          Knowing Pascal, Python or another language is a head start, not a detour. Tell us what you bring and we build the bridge from there.
        </p>
        <ul className="mt-8 flex flex-col gap-4">
          {[
            ["Your languages count", "Programming languages you know become the bridge into Java."],
            ["Explained your way", "Follow-up questions and explanations can come in German, English or French."],
            ["Nothing is graded", "This only shapes your questions. You can change it later."],
          ].map(([t, d]) => (
            <li key={t} className="flex gap-3">
              <span aria-hidden="true" className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-fg"><Icon name="check" size={14} /></span>
              <p><strong>{t}.</strong> <span className="text-muted">{d}</span></p>
            </li>
          ))}
        </ul>
      </div>

      <form onSubmit={submit} noValidate className={`flex flex-col gap-7 ${panel}`}>
        <div>
          <label htmlFor={`${uid}-bg`} className="text-base font-semibold">Your background <span className="font-normal text-muted">(optional)</span></label>
          <p className="mt-1 text-sm text-muted">For example: studies, previous courses, what you already programmed.</p>
          <textarea
            id={`${uid}-bg`}
            name="background"
            autoComplete="off"
            rows={3}
            value={background}
            onChange={(e) => setBackground(e.target.value)}
            className={`mt-2 ${field}`}
          />
        </div>

        <div className="border-t border-line" />

        <Choices
          id={`${uid}-prog`}
          legend="Programming languages you know"
          options={PROGRAMMING_OPTIONS}
          exclusive={{ value: "none", label: "None yet" }}
          selected={prog}
          onChange={setProg}
          otherText={progOther}
          onOtherText={setProgOther}
          otherLabel="Other programming languages"
          otherPlaceholder="e.g. Rust, Go…"
          error={errors.prog}
          errorId={`${uid}-prog-err`}
        />

        <div className="border-t border-line" />

        <Choices
          id={`${uid}-spoken`}
          legend="Languages you speak"
          options={SPOKEN_OPTIONS}
          selected={spoken}
          onChange={setSpoken}
          otherText={spokenOther}
          onOtherText={setSpokenOther}
          otherLabel="Other spoken languages"
          otherPlaceholder="e.g. Swedish, Polish…"
          error={errors.spoken}
          errorId={`${uid}-spoken-err`}
        />

        <div className="border-t border-line" />

        <fieldset>
          <legend className="text-base font-semibold">Preferred explanation language</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {EXPLANATION_OPTIONS.map((o) => {
              const id = `${uid}-lang-${o.value}`;
              const checked = lang === o.value;
              return (
                <div key={o.value}>
                  <input id={id} type="radio" name={`${uid}-lang`} className="peer sr-only" checked={checked} onChange={() => setLang(o.value)} />
                  <label
                    htmlFor={id}
                    lang={o.value}
                    className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-2 px-4 py-2 text-sm font-medium transition-colors duration-150 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus ${
                      checked ? "border-primary bg-primary-soft" : "border-control bg-surface hover:bg-primary-soft"
                    }`}
                  >
                    <span aria-hidden="true" className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${checked ? "border-primary bg-primary" : "border-control bg-surface"}`}>
                      {checked && <span className="h-2 w-2 rounded-full bg-primary-fg" />}
                    </span>
                    {o.label}
                  </label>
                </div>
              );
            })}
          </div>
        </fieldset>

        <div>
          {courseTitle && <p className="mb-2 text-sm text-muted">Course for this learner · {courseTitle}</p>}
          <button type="submit" className={`w-full sm:w-auto ${btnPrimary}`}>
            {courseTitle ? "Continue with this course" : "Continue to upload"}
          </button>
        </div>
      </form>
    </section>
  );
}
