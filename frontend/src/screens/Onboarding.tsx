// Step 1: who is the student? Answers stay in app state until the course exists.
import { useId, useState, type FormEvent } from "react";
import { Choices } from "../components/Choices";
import { EXPLANATION_OPTIONS, PROGRAMMING_OPTIONS, SPOKEN_OPTIONS, type Profile } from "../lib/profile";
import { usePrefs } from "../lib/prefs";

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
}

export function Onboarding({ initial, onDone }: Props) {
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
    <section aria-labelledby={`${uid}-h`}>
      <h1 id={`${uid}-h`} className="text-2xl font-bold">Tell us about you</h1>
      <p className="mt-2 max-w-2xl text-muted">
        We use this to explain things in the way that fits you — for example by building on a language you already know.
      </p>

      <form onSubmit={submit} noValidate className="mt-6 flex max-w-2xl flex-col gap-6">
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
            className="mt-2 w-full rounded-md border border-line bg-surface px-3 py-2"
          />
        </div>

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
          error={errors.prog}
          errorId={`${uid}-prog-err`}
        />

        <Choices
          id={`${uid}-spoken`}
          legend="Languages you speak"
          options={SPOKEN_OPTIONS}
          selected={spoken}
          onChange={setSpoken}
          otherText={spokenOther}
          onOtherText={setSpokenOther}
          otherLabel="Other spoken languages"
          error={errors.spoken}
          errorId={`${uid}-spoken-err`}
        />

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
                    className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus ${
                      checked ? "border-primary bg-primary-soft" : "border-line bg-surface hover:bg-primary-soft"
                    }`}
                  >
                    <span aria-hidden="true" className={`flex h-4 w-4 items-center justify-center rounded-full border-2 border-line ${checked ? "bg-primary" : "bg-surface"}`}>
                      {checked && <span className="h-1.5 w-1.5 rounded-full bg-primary-fg" />}
                    </span>
                    {o.label}
                  </label>
                </div>
              );
            })}
          </div>
        </fieldset>

        <div>
          <button type="submit" className="rounded-md bg-primary px-5 py-2.5 font-semibold text-primary-fg hover:bg-primary-hover">
            Continue to upload
          </button>
        </div>
      </form>
    </section>
  );
}
