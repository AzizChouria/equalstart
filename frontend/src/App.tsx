// Course-first app: Onboarding → Upload → Analysis (built); Diagnostic → Priorities → Learn → Progress (placeholders).
import { useState } from "react";
import type { CourseResponse } from "./api/course-types";
import { Shell } from "./components/Shell";
import type { Profile } from "./lib/profile";
import { STEPS, type StepId } from "./lib/steps";
import { usePrefs } from "./lib/prefs";
import { Analysis } from "./screens/Analysis";
import { Onboarding } from "./screens/Onboarding";
import { Placeholder } from "./screens/Placeholder";
import { Upload } from "./screens/Upload";

const PLACEHOLDERS: Record<string, { title: string; blurb: string }> = {
  diagnostic: { title: "Diagnostic", blurb: "A short check on 2–3 concepts, with a follow-up in another language to tell a wording gap from a concept gap." },
  priorities: { title: "Priorities", blurb: "What to learn first, in dependency order, with the evidence behind each finding." },
  learn: { title: "Learn", blurb: "One module: explanation, example, exercise, progressive hints, feedback, reflection and a fresh reassessment." },
  progress: { title: "Progress", blurb: "Your saved progress across diagnostic, modules and reassessment." },
};

export default function App() {
  const { announce } = usePrefs();
  const [step, setStep] = useState<StepId>("onboarding");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [course, setCourse] = useState<CourseResponse | null>(null);

  const reachable = (id: StepId) => {
    if (id === "onboarding") return true;
    if (id === "upload") return profile !== null;
    return profile !== null && course !== null; // analysis + placeholders need a course
  };

  const go = (id: StepId) => {
    if (!reachable(id)) return;
    setStep(id);
    announce(`${STEPS.find((s) => s.id === id)?.label} step`);
  };

  return (
    <Shell step={step} reachable={reachable} onGo={go}>
      {step === "onboarding" && <Onboarding initial={profile} onDone={(p) => { setProfile(p); setStep("upload"); }} />}
      {step === "upload" && <Upload onCourse={(c) => { setCourse(c); setStep("analysis"); }} />}
      {step === "analysis" && course && <Analysis course={course} />}
      {PLACEHOLDERS[step] && <Placeholder {...PLACEHOLDERS[step]} />}
    </Shell>
  );
}
