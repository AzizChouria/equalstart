// Human-readable messages for every API error code in CONTRACT.md (course-first section).
import { ApiError } from "../api/client";

const BY_CODE: Record<string, string> = {
  bad_request: "The request wasn't valid. Please check your input and try again.",
  not_found: "We couldn't find that. It may have expired — please start again.",
  invalid_phase: "That step isn't available right now. Please reload and continue from where you were.",
  submission_conflict: "This was already submitted with different content. Please reload and try again.",
  pdf_too_large: "That PDF is too large. Please use a file up to 8 MB and at most 20 pages (the demo excerpt is 6 pages).",
  pdf_invalid: "That file doesn't look like a valid PDF. Please check it opens on your computer and try again.",
  pdf_no_text: "We couldn't find any text in that PDF — it may be scanned images. Please upload a PDF with selectable text.",
  pdf_encrypted: "That PDF is password-protected. Please remove the protection and upload it again.",
  pdf_no_relevant_text: "We couldn't find passages for this prerequisite. Try material that covers it and has selectable text.",
  pdf_invalid_focus: "Choose a target course and prerequisite before uploading a full PDF.",
  invalid_question: "That question is no longer active. Please reload to continue from where you were.",
  module_unavailable: "You can start a learning module for a concept listed in your priorities. Please choose one from the Priorities step.",
  reflection_required: "Please write a short reflection first.",
  diagnostic_unavailable: "This course doesn't have a supported diagnostic yet.",
  provider_timeout: "Ana took too long to answer. Retry sends the same message again, so nothing is done twice.",
  provider_error: "Ana's model had a problem. Retry sends the same message again.",
  llm_unavailable: "Our AI service isn't available right now, so we couldn't analyse the PDF. Try again in a moment — or, if you analysed this exact PDF before, try the saved analysis.",
};

const BY_STATUS: Record<number, string> = {
  400: BY_CODE.bad_request, 404: BY_CODE.not_found, 409: BY_CODE.invalid_phase,
  413: BY_CODE.pdf_too_large, 422: BY_CODE.pdf_invalid, 503: BY_CODE.llm_unavailable,
};

/** Message for any thrown value from the API client. */
export const SERVER_UNREACHABLE = "We couldn't reach the server. If you run it yourself, check that the backend is running on port 8000, then try again.";

export function describeError(e: unknown): string {
  // A gateway error with no API error body (e.g. the dev proxy when the backend is down) is "unreachable", not a bug.
  if (e instanceof ApiError && !e.code && (e.status === 502 || e.status === 503 || e.status === 504)) return SERVER_UNREACHABLE;
  if (e instanceof ApiError) {
    return BY_CODE[e.code] ?? BY_STATUS[e.status] ?? `Something went wrong (${e.code || e.status}). Please try again.`;
  }
  return SERVER_UNREACHABLE;
}

/** Shown when "Try saved analysis" finds nothing (404 from POST /courses?use_cached=true). */
export const NO_SAVED_ANALYSIS = "There's no saved analysis for this exact file. Only a byte-identical copy of a PDF that was analysed before can be reused.";

/** The backend can't analyse right now: offer the saved-analysis retry. */
export const isLlmUnavailable = (e: unknown) => e instanceof ApiError && (e.code === "llm_unavailable" || e.status === 503);

/** Backend limit: 8 MiB (and 20 pages / 40 000 characters, checked server-side). */
export const MAX_PDF_BYTES = 8 * 1024 * 1024;
export const MAX_MENTOR_PDF_BYTES = 50 * 1024 * 1024;
/** Message for a PDF that fails the client-side check, or null if it's fine. */
export function validatePdf(file: File, limit = MAX_PDF_BYTES): string | null {
  const looksPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!looksPdf) return "Please choose a PDF file (.pdf).";
  if (file.size === 0) return "That file is empty.";
  if (file.size > limit) return `Choose a PDF up to ${limit / (1024 * 1024)} MiB.`;
  return null;
}
