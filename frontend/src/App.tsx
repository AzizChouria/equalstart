// Course-first app: Onboarding → Upload → Analysis → Diagnostic → Priorities → Learn → Progress.
// The current step lives in the URL hash (Back/Forward work), and ids are kept in sessionStorage so a reload resumes.
import { useCallback, useEffect, useRef, useState } from "react";
import { getCourse, getModule, getStudent, postChat, usingFixtures } from "./api/client";
import type { AnaTurn } from "./api/ana-extensions";
import { describeError } from "./lib/errors";
import type { CourseResponse, ModuleResponse, StudentResponse } from "./api/course-types";
import { Shell } from "./components/Shell";
import type { Profile } from "./lib/profile";
import { clearSession, loadSession, saveSession } from "./lib/session";
import { STEPS, type StepId } from "./lib/steps";
import { usePrefs } from "./lib/prefs";
import { Analysis } from "./screens/Analysis";
import { Diagnostic } from "./screens/Diagnostic";
import { Onboarding } from "./screens/Onboarding";
import { Learn } from "./screens/Learn";
import { Priorities } from "./screens/Priorities";
import { Progress } from "./screens/Progress";
import { Upload } from "./screens/Upload";
import { Mentor } from "./screens/Mentor";
import { AnaChat, clearBoards } from "./screens/AnaChat";

const hashStep = (): StepId | null => {
  const m = /^#\/([a-z]+)$/.exec(window.location.hash);
  const found = STEPS.find((s) => s.id === m?.[1]);
  return found ? found.id : null;
};

/** Which steps are open, given what exists so far. */
const isReachable = (id: StepId, p: Profile | null, c: CourseResponse | null, s: StudentResponse | null, m: ModuleResponse | null) => {
  if (id === "onboarding") return true;
  if (id === "upload") return p !== null;
  if (id === "analysis") return p !== null && c !== null;
  if (!p || !c || !s) return false;
  if (id === "diagnostic") return true;
  if (s.phase === "diagnostic") return false;
  return id !== "learn" || m?.student_id === s.student_id;
};

/** The furthest sensible step to land on when there is no (valid) hash. */
const landing = (p: Profile | null, c: CourseResponse | null, s: StudentResponse | null = null): StepId =>
  s ? (s.phase === "diagnostic" ? "diagnostic" : "priorities") : c ? "analysis" : p ? "upload" : "onboarding";

export default function App() {
  const [mentor, setMentor] = useState(() => !hashStep());
  useEffect(() => {
    const onLocation = () => {
      if (window.location.hash === "#main") return;
      setMentor(!hashStep());
    };
    window.addEventListener("hashchange", onLocation);
    window.addEventListener("popstate", onLocation);
    return () => {
      window.removeEventListener("hashchange", onLocation);
      window.removeEventListener("popstate", onLocation);
    };
  }, []);
  return mentor ? <AnaHome /> : <CourseJourney />;
}

function CourseJourney() {
  const { announce } = usePrefs();
  const [step, setStepState] = useState<StepId>(hashStep() ?? "onboarding");
  const [booting, setBooting] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [course, setCourse] = useState<CourseResponse | null>(null);
  // Created once by the explicit "Start diagnostic" click; dropped when a different course is loaded.
  const [student, setStudent] = useState<StudentResponse | null>(null);
  // The learning module, created by the explicit "Start with …" click on Priorities (or restored on reload).
  const [module, setModule] = useState<ModuleResponse | null>(null);
  const live = useRef({ profile, course, student, module });
  live.current = { profile, course, student, module };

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
      let p = saved.profile, c: CourseResponse | null = null, s: StudentResponse | null = null, m: ModuleResponse | null = null;
      try {
        if (p && saved.courseId) c = await getCourse(saved.courseId);
        if (p && c && saved.studentId) s = await getStudent(saved.studentId, { courseId: c.course_id, profile: p });
        if (s?.current_module_id) m = await getModule(s.current_module_id);
      } catch {
        // Stale ids (e.g. the server was reset): start over rather than show a broken screen.
        clearSession(); p = null; c = null; s = null; m = null;
        announce("We couldn't restore your previous session, so we started over.", "assertive");
      }
      if (cancelled) return;
      setProfile(p); setCourse(c); setStudent(s); setModule(m);
      const wanted = hashStep();
      setStep(wanted && isReachable(wanted, p, c, s, m) ? wanted : landing(p, c, s), true);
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
      const { profile: p, course: c, student: s, module: m } = live.current;
      const wanted = hashStep();
      if (wanted && isReachable(wanted, p, c, s, m)) setStepState(wanted);
      else setStep(landing(p, c, s), true);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [setStep]);

  const reachable = (id: StepId) => isReachable(id, profile, course, student, module);
  const go = (id: StepId) => {
    if (!reachable(id)) return;
    setStep(id);
    announce(`${STEPS.find((s) => s.id === id)?.label} step`);
  };
  const newRun = () => {
    setStudent(null);
    setModule(null);
    setStep("onboarding");
    announce("New learner. You can update the profile and use the same course.");
  };

  if (booting) {
    return (
      <Shell step={step} reachable={() => false} onGo={() => {}}>
        <p className="text-muted" role="status">Restoring your session…</p>
      </Shell>
    );
  }

  return (
    <Shell step={step} reachable={reachable} onGo={go} learningDone={module?.phase === "done"}>
      {step === "onboarding" && <Onboarding initial={profile} courseTitle={course?.title} onDone={(p) => {
        setStudent(null);
        setModule(null);
        setProfile(p);
        setStep(course ? "analysis" : "upload");
      }} />}
      {step === "upload" && (
        <Upload
          onCourse={(c) => {
            setStudent((s) => (s?.course_id === c.course_id ? s : null));
            setModule((m) => (student?.course_id === c.course_id ? m : null));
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
          onDone={() => {
            // The server moved the student on when the last question was answered; mirror that here.
            setStudent((s) => s?.phase === "diagnostic" ? { ...s, phase: "learning", current_question: null } : s);
            setStep("priorities");
          }}
        />
      )}
      {step === "priorities" && student && course && (
        <Priorities
          studentId={student.student_id}
          concepts={course.concepts}
          edges={course.edges}
          module={module}
          onModule={(m) => {
            if (m.student_id !== live.current.student?.student_id) return;
            setModule(m);
            setStep("learn");
          }}
          onContinue={() => setStep(module ? "learn" : "progress")}
        />
      )}
      {step === "learn" && student && course && (
        <Learn
          key={module?.module_id ?? "none"}
          module={module}
          concept={course.concepts.find((c) => c.id === module?.concept_id)}
          onPriorities={() => setStep("priorities")}
          onProgress={() => setStep("progress")}
          onNewRun={newRun}
          onModuleChange={(updated) => {
            setModule((current) => current?.module_id === updated.module_id && current.student_id === updated.student_id
              ? updated : current);
          }}
        />
      )}
      {step === "progress" && student && course && (
        <Progress
          studentId={student.student_id}
          concepts={course.concepts}
          edges={course.edges}
          module={module}
          onPriorities={() => setStep("priorities")}
          onLearn={() => setStep("learn")}
          onNewRun={newRun}
        />
      )}
    </Shell>
  );
}

/**
 * Studio owns the readiness checks. Ana opens from a completed Studio plan, or restores a saved chat via ?s=.
 */
function AnaHome() {
  const [session, setSession] = useState<{ id: string; initial?: AnaTurn[]; goal?: string } | null>(() => {
    const id = new URLSearchParams(window.location.search).get("s");
    return id ? { id } : null;
  });
  const { announce } = usePrefs();
  const starting = useRef(false);
  const reviewRequest = useRef<{ runId: string; submissionId: string } | null>(null);
  const [resets, setResets] = useState(0);

  // After "New student", continue on the goal page's first field.
  useEffect(() => { if (resets) document.getElementById("target-subject")?.focus(); }, [resets]);

  /** A fresh start in this tab: no session in the URL, no cached boards. Nothing on the server is touched. */
  function newStudent() {
    clearBoards();
    const params = new URLSearchParams(window.location.search);
    params.delete("s");
    const query = params.toString();
    // Replace, not push: Back must not bring the previous student's link back.
    window.history.replaceState(null, "", window.location.pathname + (query ? `?${query}` : ""));
    setSession(null);
    setResets((n) => n + 1);
    announce("New student. Enter a target subject to start.");
  }

  async function startChat(subject: string, syllabusCourseId?: string) {
    if (starting.current) return;  // a ref, not state: two clicks in the same instant must not open two sessions
    starting.current = true;
    try { await openChat(subject, syllabusCourseId); } finally { starting.current = false; }
  }

  async function reviewStudio(runId: string) {
    if (starting.current) return;
    const key = `equalstart.studio.ana.${runId}`;
    const saved = sessionStorage.getItem(key);
    if (saved) {
      showReview(saved);
      return;
    }
    starting.current = true;
    if (reviewRequest.current?.runId !== runId) {
      reviewRequest.current = { runId, submissionId: crypto.randomUUID() };
    }
    try {
      const opening = await postChat({ studio_run_id: runId, submission_id: reviewRequest.current.submissionId });
      sessionStorage.setItem(key, opening.session_id);
      showReview(opening.session_id, opening);
    } catch (e) {
      throw new Error(describeError(e));
    } finally {
      starting.current = false;
    }
  }

  function showReview(id: string, initial?: AnaTurn) {
    const params = new URLSearchParams(window.location.search);
    params.set("s", id);
    window.history.replaceState(null, "", `?${params}`);
    setSession({ id, initial: initial ? [initial] : undefined });
  }

  async function openChat(subject: string, syllabusCourseId?: string) {
    let opening: AnaTurn;
    try {
      opening = await postChat({ submission_id: crypto.randomUUID() });
    } catch (e) {
      throw new Error(describeError(e));
    }
    try {
      const goal = await postChat({
        submission_id: crypto.randomUUID(), session_id: opening.session_id,
        event: { type: "chip_selected", chip: "goal", value: subject, course_id: syllabusCourseId },
      });
      setSession({ id: opening.session_id, initial: [opening, goal] });
    } catch (e) {
      if (syllabusCourseId) throw e; // Keep the upload on the goal form for retry.
      setSession({ id: opening.session_id, initial: [opening], goal: subject });
    }
    const params = new URLSearchParams(window.location.search);
    params.set("s", opening.session_id);
    window.history.pushState(null, "", `?${params}`);
  }
  return (
    <Shell action={session ? <button type="button" className="arena-link px-3" onClick={newStudent}>Back to study plan</button> : undefined}>
      {session ? <AnaChat key={session.id} sessionId={session.id} initial={session.initial} goal={session.goal} />
        : <Mentor onReview={reviewStudio} onFixtureGoal={usingFixtures ? startChat : undefined} />}
    </Shell>
  );
}
