// Human-readable messages for every API error code in the draft contract.
import { ApiError } from "../api/client";

const BY_CODE: Record<string, string> = {
  bad_request: "The request wasn't valid. Please check your input and try again.",
  not_found: "We couldn't find that. It may have expired — please start again.",
  invalid_phase: "That step isn't available right now. Please reload and continue from where you were.",
  submission_conflict: "This was already submitted with different content. Please reload and try again.",
  pdf_too_large: "That PDF is too large. Please use a file up to 10 MB (try exporting fewer pages).",
  pdf_no_text: "We couldn't find any text in that PDF — it may be scanned images. Please upload a PDF with selectable text.",
  pdf_encrypted: "That PDF is password-protected. Please remove the protection and upload it again.",
  analysis_invalid: "We couldn't turn this PDF into a reliable concept list. Try a different excerpt (a few slides of one topic work best).",
  provider_error: "Our AI service had a problem analysing the PDF. Please try again in a moment.",
  provider_timeout: "The analysis took too long. Please try again, or upload fewer pages.",
};

const BY_STATUS: Record<number, string> = {
  400: BY_CODE.bad_request, 404: BY_CODE.not_found, 409: BY_CODE.invalid_phase, 413: BY_CODE.pdf_too_large,
  422: BY_CODE.analysis_invalid, 502: BY_CODE.provider_error, 504: BY_CODE.provider_timeout,
};

/** Message for any thrown value from the API client. */
export function describeError(e: unknown): string {
  if (e instanceof ApiError) {
    return BY_CODE[e.code] ?? BY_STATUS[e.status] ?? `Something went wrong (${e.code || e.status}). Please try again.`;
  }
  return "We couldn't reach the server. Check your connection and try again.";
}

/** Message for a PDF that fails the client-side check, or null if it's fine. */
export const MAX_PDF_BYTES = 10 * 1024 * 1024;
export function validatePdf(file: File): string | null {
  const looksPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!looksPdf) return "Please choose a PDF file (.pdf).";
  if (file.size === 0) return "That file is empty.";
  if (file.size > MAX_PDF_BYTES) return BY_CODE.pdf_too_large;
  return null;
}
