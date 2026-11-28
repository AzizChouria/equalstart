// Course-first app: Onboarding → Upload → Analysis → Diagnostic (built); Priorities → Learn → Progress (placeholders).
// The current step lives in the URL hash (Back/Forward work), and ids are kept in sessionStorage so a reload resumes.
import { useCallback, useEffect, useRef, useState } from "react";
import { getCourse, getStudent } from "./api/client";
import type { CourseResponse, StudentResponse } from "./api/course-types";
import { Shell } from "./components/Shell";
import type { Profile } from "./lib/profile";
import { clearSession, loadSession, saveSession } from "./lib/session";
import { STEPS, type StepId } from "./lib/steps";
import { usePrefs } from "./lib/prefs";
import { Analysis } from "./screens/Analysis";
import { Diagnostic } from "./screens/Diagnostic";
import { Onboarding } from "./screens/Onboarding";
import { Placeholder } from "./screens/Placeholder";
import { Priorities } from "./screens/Priorities";
import { Upload } from "./screens/Upload";

const PLACEHOLDERS: Record<string, { title: string; blurb: string }> = {
  learn: { title: "Learn", blurb: "One module: explanation, example, exercise, progressive hints, feedback, reflection and a fresh reassessment." },
  progress: { title: "Progress", blurb: "Your saved progress across diagnostic, modules and reassessment." },
};

const hashStep = (): StepId | null => {
  const m = /^#\/([a-z]+)$/.exec(window.location.hash);
  const found = STEPS.find((s) => s.id === m?.[1]);
  return found ? found.id : null;
};

/** Which steps are open, given what exists so far. */
const isReachable = (id: StepId, p: Profile | null, c: CourseResponse | null, s: StudentResponse | null) => {
  if (id === "onboarding") return true;
  if (id === "upload") return p !== null;
  if (id === "analysis") return p !== null && c !== null;
  return p !== null && c !== null && s !== null; // diagnostic and later need a student
};

/** The furthest sensible step to land on when there is no (valid) hash. */
const landing = (p: Profile | null, c: CourseResponse | null): StepId => (c ? "analysis" : p ? "upload" : "onboarding");

export default function App() {
  const { announce } = usePrefs();
  const [step, setStepState] = useState<StepId>(hashStep() ?? "onboarding");
  const [booting, setBooting] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [course, setCourse] = useState<CourseResponse | null>(null);
  // Created once by the explicit "Start diagnostic" click; dropped when a different course is loaded.
  const [student, setStudent] = useState<StudentResponse | null>(null);
  const live = useRef({ profile, course, student });
  live.current = { profile, course, student };

  /** Change step and record it in the URL (a new history entry, so Back works). */
  const setStep = useCallback((id: StepId, replace = false) => {
    setStepState(id);
    const url = `#/${id}`;
    if (window.location.hash !== url) window.history[replace ? "replaceState" : "pushState"](null, "", url);
  }, []);

  // Resume after a reload: restore profile, re-fetch the course and student, then land on the hash step if it's open.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved = loadSession();
      let p = saved.profile, c: CourseResponse | null = null, s: StudentResponse | null = null;
      try {
        if (p && saved.courseId) c = await getCourse(saved.courseId);
        if (p && c && saved.studentId) s = await getStudent(saved.studentId, { courseId: c.course_id, profile: p });
      } catch {
        // Stale ids (e.g. the server was reset): start over rather than show a broken screen.
        clearSession(); p = null; c = null; s = null;
        announce("We couldn't restore your previous session, so we started over.", "assertive");
      }
      if (cancelled) return;
      setProfile(p); setCourse(c); setStudent(s);
      const wanted = hashStep();
      setStep(wanted && isReachable(wanted, p, c, s) ? wanted : landing(p, c), true);
      setBooting(false);
    })();
    return () => { cancelled = true; };
  }, [announce, setStep]);

  // Keep what a reload needs.
  useEffect(() => {
    if (booting) return;
    saveSession({ profile, courseId: course?.course_id ?? null, studentId: student?.student_id ?? null });
  }, [booting, profile, course, student]);

  // Browser Back/Forward: follow the hash, but never into a step that isn't open yet.
  useEffect(() => {
    const onPop = () => {
      const { profile: p, course: c, student: s } = live.current;
      const wanted = hashStep();
      if (wanted && isReachable(wanted, p, c, s)) setStepState(wanted);
      else setStep(landing(p, c), true);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [setStep]);

  const reachable = (id: StepId) => isReachable(id, profile, course, student);
  const go = (id: StepId) => {
    if (!reachable(id)) return;
    setStep(id);
    announce(`${STEPS.find((s) => s.id === id)?.label} step`);
  };

  if (booting) {
    return (
      <Shell step={step} reachable={() => false} onGo={() => {}}>
        <p className="text-muted" role="status">Restoring your session…</p>
      </Shell>
    );
  }

  return (
    <Shell step={step} reachable={reachable} onGo={go}>
      {step === "onboarding" && <Onboarding initial={profile} onDone={(p) => { setProfile(p); setStep("upload"); }} />}
      {step === "upload" && (
        <Upload
          onCourse={(c) => {
            setStudent((s) => (s?.course_id === c.course_id ? s : null));
            setCourse(c);
            setStep("analysis");
          }}
        />
      )}
      {step === "analysis" && course && profile && (
        <Analysis
          course={course}
          profile={profile}
          student={student?.course_id === course.course_id ? student : null}
          onStudent={setStudent}
          onContinue={() => setStep("diagnostic")}
        />
      )}
      {step === "diagnostic" && student && course && (
        <Diagnostic
          student={student}
          conceptLabels={Object.fromEntries(course.concepts.map((c) => [c.id, c.label.en]))}
          onDone={() => setStep("priorities")}
        />
      )}
      {step === "priorities" && student && course && (
        <Priorities
          studentId={student.student_id}
          concepts={course.concepts}
          edges={course.edges}
          onContinue={() => setStep("learn")}
        />
      )}
      {PLACEHOLDERS[step] && <Placeholder {...PLACEHOLDERS[step]} />}
    </Shell>
  );
}
