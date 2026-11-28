// The ONLY place that decides between canned fixtures and the real backend (VITE_FIXTURES=1).
// Everything else in the app calls these functions and never checks the flag itself,
// except the UI that must *show* the "Demo fixtures" badge (reads `usingFixtures`).
import type { ApiErrorBody, CourseAnalysis } from "./draft-types";
import { FIXTURE_COURSE } from "./fixtures/course";

export const usingFixtures = import.meta.env.VITE_FIXTURES === "1";
const BASE = `${import.meta.env.VITE_API_URL ?? ""}/api`;

/** Error returned by the API (or simulated in fixture mode). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly cachedAvailable: boolean;
  readonly courseId?: string;
  constructor(status: number, body: Partial<ApiErrorBody>) {
    super(body.message ?? body.error ?? `HTTP ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.code = body.error ?? "";
    this.cachedAvailable = body.cached_available === true;
    this.courseId = body.course_id;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, init);
  if (!res.ok) {
    let body: Partial<ApiErrorBody> = {};
    try { body = await res.json(); } catch { /* non-JSON error body */ }
    throw new ApiError(res.status, body);
  }
  return (await res.json()) as T;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---- Fixture-mode simulation of upload errors, driven by the file name (demo/testing only) ----
//   "err-<code>.pdf"  → that error     (e.g. err-pdf_no_text.pdf, err-provider_timeout.pdf)
//   "cached*.pdf"     → provider_error with cached_available (exercises the "load cached" button)
const ERROR_STATUS: Record<string, number> = {
  bad_request: 400, pdf_too_large: 413, pdf_no_text: 422, pdf_encrypted: 422, analysis_invalid: 422,
  provider_error: 502, provider_timeout: 504, not_found: 404, invalid_phase: 409,
};
function fixtureUploadError(name: string): ApiError | null {
  const m = /err-([a-z_]+)/i.exec(name);
  if (m && ERROR_STATUS[m[1]]) return new ApiError(ERROR_STATUS[m[1]], { error: m[1], message: "Simulated error (fixture)" });
  if (/cached/i.test(name)) {
    return new ApiError(502, { error: "provider_error", message: "Simulated error (fixture)", cached_available: true, course_id: FIXTURE_COURSE.course_id });
  }
  return null;
}

/** POST /courses (multipart pdf) → CourseAnalysis */
export async function uploadCourse(file: File): Promise<CourseAnalysis> {
  if (usingFixtures) {
    await sleep(1400);
    const err = fixtureUploadError(file.name);
    if (err) throw err;
    return FIXTURE_COURSE;
  }
  const form = new FormData();
  form.append("pdf", file);
  return request<CourseAnalysis>("/courses", { method: "POST", body: form });
}

/** GET /courses/{course_id} → CourseAnalysis (also how a cached analysis is loaded) */
export async function getCourse(courseId: string): Promise<CourseAnalysis> {
  if (usingFixtures) {
    await sleep(500);
    if (courseId !== FIXTURE_COURSE.course_id) throw new ApiError(404, { error: "not_found", message: "Unknown fixture course" });
    return { ...FIXTURE_COURSE, source: "cached", analyzed_at: "2026-11-27T21:15:00Z" };
  }
  return request<CourseAnalysis>(`/courses/${encodeURIComponent(courseId)}`);
}
