// The ONLY place that decides between canned fixtures and the real backend (VITE_FIXTURES=1).
// Everything else in the app calls these functions and never checks the flag itself,
// except the UI that must *show* the "Demo fixtures" badge (reads `usingFixtures`).
import type { CourseQuestion, CourseResponse, CourseSubmission, DiagnosticResult } from "./course-types";
import type { ErrorResponse } from "./types";
import { FIXTURE_COURSE } from "./fixtures/course";
import { FIXTURE_QUESTION, fixtureResult } from "./fixtures/diagnostic";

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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, init);
  if (!res.ok) {
    let body: Partial<ErrorResponse> = {};
    try { body = await res.json(); } catch { /* non-JSON error body */ }
    throw new ApiError(res.status, body);
  }
  return (await res.json()) as T;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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
export async function uploadCourse(file: File, opts: { useCached?: boolean } = {}): Promise<CourseResponse> {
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
  return request<CourseResponse>(`/courses${opts.useCached ? "?use_cached=true" : ""}`, { method: "POST", body: form });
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

// ---- Diagnostic (student routes are not implemented on the backend yet → fixtures only) ----
const notConnected = () =>
  new ApiError(501, { error: "not_implemented", message: "The diagnostic API isn't connected yet." });

/** POST /students/{sid}/diagnostic/next → the current unanswered question (null when finished). */
export async function getNextQuestion(_studentId: string): Promise<CourseQuestion | null> {
  if (!usingFixtures) throw notConnected();
  await sleep(300);
  return FIXTURE_QUESTION;
}

/** POST /students/{sid}/diagnostic/answer. Reuse the same submission_id when retrying. */
export async function submitDiagnosticAnswer(_studentId: string, sub: CourseSubmission): Promise<DiagnosticResult> {
  if (!usingFixtures) throw notConnected();
  await sleep(600);
  if (sub.question_id !== FIXTURE_QUESTION.question_id) throw new ApiError(404, { error: "not_found", message: "Unknown fixture question" });
  return fixtureResult(sub.answer);
}
