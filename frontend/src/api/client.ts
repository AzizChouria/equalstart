// The ONLY place that decides between canned fixtures and the real backend (VITE_FIXTURES=1).
// Everything else in the app calls these functions and never checks the flag itself,
// except the UI that must *show* the "Demo fixtures" badge (reads `usingFixtures`).
import type { CourseQuestion, CourseResponse, CourseSubmission, CreateStudent, DiagnosticResult, ModuleAttemptResult, ModuleResponse, NextQuestionResponse, PrioritiesResponse, ProgressResponse, ReassessmentResult, ReflectionRequest, ReflectionResult, StudentResponse } from "./course-types";
import type { AnaRequest, ErrorResponse } from "./types";
import type { CourseFocus, MentorFeedback, MentorQuestionId, MentorRun, PageEvidence } from "./course-types";
import { FIXTURE_COURSE } from "./fixtures/course";
import { fixtureAnswer, fixtureCreateStudent, fixtureGetStudent, fixtureNext, fixturePriorities } from "./fixtures/diagnostic";
import { fixtureAttempt, fixtureCreateModule, fixtureGetModule, fixtureProgress, fixtureReassess, fixtureReflection } from "./fixtures/learning";
import type { AnaSessionView, AnaTurn, MentorAnswerBody } from "./ana-extensions";
import { fixtureChatGet, fixtureChatPost } from "./fixtures/chat";
import type { Profile } from "../lib/profile";

export const usingFixtures = import.meta.env.VITE_FIXTURES === "1";
const BASE = `${import.meta.env.VITE_API_URL ?? ""}/api`;

/** Error returned by the API (or simulated in fixture mode). Body shape: { error, message }. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, body: Partial<ErrorResponse>) {
    super(body.message ?? body.error ?? `HTTP ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.code = body.error ?? "";
  }
}

async function checkedResponse(path: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(`${BASE}${path}`, init);
  if (!res.ok) {
    let body: Partial<ErrorResponse> = {};
    try { body = await res.json(); } catch { /* non-JSON error body */ }
    throw new ApiError(res.status, body);
  }
  return res;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  return (await (await checkedResponse(path, init)).json()) as T;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const createMentorRun = (subject: string, syllabus_course_id?: string, background?: "fr_pascal") =>
  request<MentorRun>("/mentor", json({ subject, syllabus_course_id, background }));
export const getMentorRun = (id: string) => request<MentorRun>(`/mentor/${encodeURIComponent(id)}`);
export const getMentorFeedback = (id: string, assessmentId: string, signal?: AbortSignal) =>
  request<MentorFeedback>(`/mentor/${encodeURIComponent(id)}/feedback?assessment_id=${encodeURIComponent(assessmentId)}`, { signal });

export async function getMarkedSlide(courseId: string, evidence: PageEvidence, pdf: Blob): Promise<Blob> {
  const form = new FormData();
  form.set("pdf", pdf, "course.pdf");
  form.set("excerpt", evidence.excerpt);
  const response = await checkedResponse(`/courses/${encodeURIComponent(courseId)}/marked-slide?page=${evidence.pdf_page}`,
    { method: "POST", body: form });
  return response.blob();
}
export const answerMentorQuestion = (id: string, question_id: MentorQuestionId, choice: number | null,
  assessment_source: "reviewed" | "ai", assessment_id: string) =>
  request<MentorRun>(`/mentor/${encodeURIComponent(id)}/answer`, json({ question_id, choice, assessment_source, assessment_id }));
export const attachMentorMaterial = (id: string, prerequisite_index: number, course_id: string) =>
  request<MentorRun>(`/mentor/${encodeURIComponent(id)}/material`, json({ prerequisite_index, course_id }));
export const buildMentorCheck = (id: string, prerequisite_index: number) =>
  request<MentorRun>(`/mentor/${encodeURIComponent(id)}/check`, json({ prerequisite_index }));
export const selectMentorCheck = (id: string, prerequisite_index: number) =>
  request<MentorRun>(`/mentor/${encodeURIComponent(id)}/select`, json({ prerequisite_index }));

// ---- Fixture-mode simulation of upload errors, driven by the file name (demo/testing only) ----
//   "err-<code>.pdf" → that error      (e.g. err-pdf_no_text.pdf, err-pdf_invalid.pdf)
//   "cached*.pdf"    → 503 llm_unavailable; retrying with use_cached=true then succeeds (source: cached)
//   any other file with use_cached=true → 404 not_found (no saved analysis for that exact file)
const ERROR_STATUS: Record<string, number> = {
  bad_request: 400, not_found: 404, pdf_too_large: 413, pdf_invalid: 422, pdf_no_text: 422,
  pdf_encrypted: 422, llm_unavailable: 503,
};

/**
 * POST /courses (multipart field `pdf`) → CourseResponse.
 * With `useCached`, POST /courses?use_cached=true: the backend looks for a saved analysis of
 * the byte-identical PDF (no course id needed) and answers with analysis_source "cached", or 404 not_found.
 */
export async function uploadCourse(file: File, opts: { useCached?: boolean; focus?: CourseFocus } = {}): Promise<CourseResponse> {
  if (usingFixtures) {
    await sleep(1400);
    const m = /err-([a-z_]+)/i.exec(file.name);
    if (m && ERROR_STATUS[m[1]]) throw new ApiError(ERROR_STATUS[m[1]], { error: m[1], message: "Simulated error (fixture)" });
    const cachedDemo = /cached/i.test(file.name);
    if (opts.useCached) {
      if (!cachedDemo) throw new ApiError(404, { error: "not_found", message: "No saved analysis for this file (fixture)" });
      return { ...FIXTURE_COURSE, analysis_source: "cached", analyzed_at: "2026-11-27T21:15:00Z" };
    }
    if (cachedDemo) throw new ApiError(503, { error: "llm_unavailable", message: "Simulated error (fixture)" });
    return FIXTURE_COURSE;
  }
  const form = new FormData();
  form.append("pdf", file);
  const params = new URLSearchParams();
  if (opts.focus) {
    const { target, prerequisite, reason, searchTerms } = opts.focus;
    params.set("target", target);
    params.set("prerequisite", prerequisite);
    params.set("reason", reason);
    searchTerms?.forEach((term) => params.append("search_term", term));
  }
  if (opts.useCached) params.set("use_cached", "true");
  const query = params.toString();
  return request<CourseResponse>(`/courses${query ? "?" + query : ""}`, { method: "POST", body: form });
}

/** GET /courses/{course_id} → CourseResponse */
export async function getCourse(courseId: string): Promise<CourseResponse> {
  if (usingFixtures) {
    await sleep(500);
    if (courseId !== FIXTURE_COURSE.course_id) throw new ApiError(404, { error: "not_found", message: "Unknown fixture course" });
    return FIXTURE_COURSE;
  }
  return request<CourseResponse>(`/courses/${encodeURIComponent(courseId)}`);
}

// ---- Students + diagnostic ----
const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

/** Onboarding profile → CreateStudent body ("None yet" becomes an empty list). */
export function toCreateStudent(courseId: string, p: Profile, a11y: { fontScale: number; highContrast: boolean }): CreateStudent {
  return {
    course_id: courseId,
    background: p.background,
    programming_languages: p.programmingLanguages.filter((l) => l !== "none"),
    spoken_languages: p.spokenLanguages,
    explanation_lang: p.explanationLang,
    accessibility: { font_scale: a11y.fontScale, high_contrast: a11y.highContrast },
  };
}

/** POST /students → StudentResponse (phase "diagnostic", current_question = the first question). */
export async function createStudent(body: CreateStudent, profile: Profile): Promise<StudentResponse> {
  if (usingFixtures) {
    await sleep(600);
    return fixtureCreateStudent(body.course_id, profile);
  }
  return request<StudentResponse>("/students", json(body));
}

/** GET /students/{sid} → resume after a reload. `ctx` is only used by fixtures, which have no server to ask. */
export async function getStudent(studentId: string, ctx: { courseId: string; profile: Profile }): Promise<StudentResponse> {
  if (usingFixtures) {
    await sleep(300);
    return fixtureGetStudent(ctx.courseId, ctx.profile);
  }
  return request<StudentResponse>(`/students/${encodeURIComponent(studentId)}`);
}

/** POST /students/{sid}/diagnostic/answer. Reuse the same submission_id ONLY when retrying the same payload. */
export async function submitDiagnosticAnswer(studentId: string, sub: CourseSubmission): Promise<DiagnosticResult> {
  if (usingFixtures) {
    await sleep(600);
    try {
      return fixtureAnswer(sub);
    } catch (e) {
      const err = e as Error & { status?: number; code?: string };
      throw new ApiError(err.status ?? 400, { error: err.code ?? "bad_request", message: err.message });
    }
  }
  return request<DiagnosticResult>(`/students/${encodeURIComponent(studentId)}/diagnostic/answer`, json(sub));
}

/** POST /students/{sid}/diagnostic/next → the persisted unanswered question (same one after a reload); null when done. */
export async function getNextQuestion(studentId: string): Promise<CourseQuestion | null> {
  if (usingFixtures) {
    await sleep(300);
    return fixtureNext();
  }
  const r = await request<NextQuestionResponse>(`/students/${encodeURIComponent(studentId)}/diagnostic/next`, { method: "POST" });
  return r.question;
}

/** GET /students/{sid}/priorities → what needs practice, in dependency order, plus every concept's state. */
export async function getPriorities(studentId: string): Promise<PrioritiesResponse> {
  if (usingFixtures) {
    await sleep(300);
    return fixturePriorities();
  }
  return request<PrioritiesResponse>(`/students/${encodeURIComponent(studentId)}/priorities`);
}

// ---- Learning module ----
/** Fixture helpers throw plain Errors tagged with status/code; wrap them like real API errors. */
function fixtureCall<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    const err = e as Error & { status?: number; code?: string };
    throw new ApiError(err.status ?? 400, { error: err.code ?? "bad_request", message: err.message });
  }
}

/** POST /students/{sid}/module — start the practice module for a concept from the priorities. */
export async function createModule(studentId: string, body: { submission_id: string; concept_id: string }): Promise<ModuleResponse> {
  if (usingFixtures) {
    await sleep(500);
    return fixtureCall(() => fixtureCreateModule(body.concept_id, body.submission_id));
  }
  return request<ModuleResponse>(`/students/${encodeURIComponent(studentId)}/module`, json(body));
}

/** GET /modules/{mid} — resume. */
export async function getModule(moduleId: string): Promise<ModuleResponse> {
  if (usingFixtures) {
    await sleep(300);
    return fixtureCall(() => fixtureGetModule(moduleId));
  }
  return request<ModuleResponse>(`/modules/${encodeURIComponent(moduleId)}`);
}

/** POST /modules/{mid}/attempt — one practice attempt. A NEW submission_id for every genuinely new attempt. */
export async function submitAttempt(moduleId: string, sub: CourseSubmission): Promise<ModuleAttemptResult> {
  if (usingFixtures) {
    await sleep(500);
    return fixtureCall(() => fixtureAttempt(moduleId, sub));
  }
  return request<ModuleAttemptResult>(`/modules/${encodeURIComponent(moduleId)}/attempt`, json(sub));
}

/** POST /modules/{mid}/reflection — a nonempty reflection opens the fresh question; a replay returns the same one. */
export async function submitReflection(moduleId: string, body: ReflectionRequest): Promise<ReflectionResult> {
  if (usingFixtures) {
    await sleep(600);
    return fixtureCall(() => fixtureReflection(moduleId, body));
  }
  return request<ReflectionResult>(`/modules/${encodeURIComponent(moduleId)}/reflection`, json(body));
}

/** POST /modules/{mid}/reassess — a gradeable answer finishes the module; `correct: null` leaves it open. */
export async function submitReassessment(moduleId: string, sub: CourseSubmission): Promise<ReassessmentResult> {
  if (usingFixtures) {
    await sleep(600);
    return fixtureCall(() => fixtureReassess(moduleId, sub));
  }
  return request<ReassessmentResult>(`/modules/${encodeURIComponent(moduleId)}/reassess`, json(sub));
}

/** GET /students/{sid}/progress — the recorded evidence, practice, reflection and reassessment. */
export async function getProgress(studentId: string): Promise<ProgressResponse> {
  if (usingFixtures) {
    await sleep(300);
    return fixtureProgress();
  }
  return request<ProgressResponse>(`/students/${encodeURIComponent(studentId)}/progress`);
}

// ---- Ana, the mentor agent ----
/** POST /chat. Every call carries its own submission_id; resend the SAME body (same id) to retry. */
export async function postChat(body: AnaRequest, signal?: AbortSignal): Promise<AnaTurn> {
  if (usingFixtures) return fixtureChatPost(body);
  return request<AnaTurn>("/chat", { ...json(body), signal });
}

/** GET /chat/{session_id}: history, stage and the pending actions, after a reload. */
export async function getChat(sessionId: string): Promise<AnaSessionView> {
  if (usingFixtures) return fixtureChatGet(sessionId);
  return request<AnaSessionView>(`/chat/${encodeURIComponent(sessionId)}`);
}

/**
 * POST the answer to a question Ana showed, to the endpoint named in the ui_action payload
 * (graded by code, never by Ana). The response is discarded on purpose: correctness is not shown client-side.
 */
export async function postAnswer(path: string, body: MentorAnswerBody | Record<string, unknown>, signal?: AbortSignal): Promise<void> {
  if (usingFixtures) { await sleep(300); return; }
  await request<unknown>(path.replace(/^\/api/, ""), { ...json(body), signal });
}
