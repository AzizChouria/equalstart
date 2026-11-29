// Step 2: upload one course PDF → POST /courses. Handles every documented error code.
import { useEffect, useId, useRef, useState, type DragEvent } from "react";
import { ApiError, uploadCourse } from "../api/client";
import type { CourseFocus, CourseResponse } from "../api/course-types";
import { describeError, isLlmUnavailable, MAX_MENTOR_PDF_BYTES, MAX_PDF_BYTES, NO_SAVED_ANALYSIS, validatePdf } from "../lib/errors";
import { usePrefs } from "../lib/prefs";
import { rememberPdf } from "../lib/localPdf";
import { btnPrimary, btnSecondary, h1, lead } from "../lib/ui";
import { Icon } from "../components/Icon";

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;

/** `compact`: the single-column version used inside Ana's chat. */
interface Props { onCourse: (c: CourseResponse) => void; focus?: CourseFocus; syllabus?: boolean; compact?: boolean; onPending?: (pending: boolean) => void }

export function Upload({ onCourse, focus, syllabus = false, compact = false, onPending }: Props) {
  const prerequisite = focus?.prerequisite;
  const byteLimit = focus ? MAX_MENTOR_PDF_BYTES : MAX_PDF_BYTES;
  const uid = useId();
  const { announce } = usePrefs();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [pending, setPending] = useState<null | "upload" | "cached">(null);
  const [error, setError] = useState<string | null>(null);
  // The same file stays selected after a 503 so "Try saved analysis" can resend it with ?use_cached=true.
  const [canTryCached, setCanTryCached] = useState(false);

  // Tell the parent while a file is being sent, and that it is over when this closes.
  const sending = pending !== null;
  useEffect(() => {
    onPending?.(sending);
    return () => onPending?.(false);
  }, [sending, onPending]);

  function fail(msg: string) { setError(msg); announce(msg, "assertive"); }

  function choose(f: File | undefined) {
    if (!f || pending) return;
    setCanTryCached(false);
    const problem = validatePdf(f, byteLimit);
    if (problem) { setFile(null); fail(problem); return; }
    setError(null);
    setFile(f);
    announce(`Selected ${f.name}, ${mb(f.size)}.`);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    choose(e.dataTransfer.files[0]);
  }

  async function analyze() {
    if (!file || pending) return;
    setPending("upload"); setError(null); setCanTryCached(false);
    announce("Analysing your PDF.");
    try {
      const course = await uploadCourse(file, { focus });
      if (focus || syllabus) await rememberPdf(course.course_id, file).catch(() => {});
      announce("Analysis complete.");
      onCourse(course);
    } catch (e) {
      fail(focus && e instanceof ApiError && e.code === "pdf_too_large" ? e.message : describeError(e));
      setCanTryCached(isLlmUnavailable(e));
      setPending(null);
    }
  }

  /** Resend the same file to POST /courses?use_cached=true (no course id needed). */
  async function loadCached() {
    if (!file || pending) return;
    setPending("cached"); setError(null);
    announce("Looking for a saved analysis of this file.");
    try {
      const course = await uploadCourse(file, { useCached: true, focus });
      if (focus || syllabus) await rememberPdf(course.course_id, file).catch(() => {});
      onCourse(course);
    } catch (e) {
      // 404 = no saved analysis for this exact file; keep the button so a later retry is possible.
      fail(e instanceof ApiError && e.status === 404
        ? focus ? "No saved analysis matches this PDF, target, and prerequisite." : NO_SAVED_ANALYSIS
        : describeError(e));
      setCanTryCached(isLlmUnavailable(e));
      setPending(null);
    }
  }

  const busy = pending !== null;

  return (
    <section aria-labelledby={`${uid}-h`} className={compact ? "grid gap-4" : "grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start"}>
      <div>
        {compact ? <h3 id={`${uid}-h`} className="font-display text-lg font-bold">{prerequisite} material (optional)</h3> : <h1 id={`${uid}-h`} className={h1}>{syllabus ? "Add target syllabus" : prerequisite ? `${prerequisite} material` : "Bring your course"}</h1>}
        {!compact && <p className={lead}>
          {syllabus ? "Add the syllabus for the course you want to take to help the mentor focus your plan."
            : prerequisite
            ? `Upload your course PDF. EqualStart will find pages about ${prerequisite} that help you prepare for ${focus.target}.`
            : "Upload the slides your lecturer actually uses. We read them to show their concepts and supporting slide excerpts."}
        </p>}
        {!compact && (prerequisite || syllabus) && (
          <p className="mt-4 text-muted">This upload is optional. You can go back and continue without a PDF.</p>
        )}
        {!compact && !prerequisite && !syllabus && <ol className="mt-8 flex flex-col gap-5">
          {[
            ["Read", "We find 4–6 concepts in the PDF and keep the slide each one comes from."],
            ["Check", "A few short questions show what you already know — and whether wording or the idea is in the way."],
            ["Bridge", "Practise the skill and try a fresh question to check your understanding."],
          ].map(([title, text], i) => (
            <li key={title} className="flex gap-4">
              <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-band font-display font-bold text-band-fg">{i + 1}</span>
              <p><strong className="font-display text-lg">{title}.</strong> <span className="text-muted">{text}</span></p>
            </li>
          ))}
        </ol>}
      </div>

      <div>
        <div
          onDragOver={(e) => { e.preventDefault(); if (!busy) setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`flex flex-col items-center gap-4 rounded-3xl border-2 border-dashed px-6 py-10 text-center transition-colors duration-150 ${
            dragging ? "border-primary bg-primary-soft" : "border-control bg-surface"
          }`}
        >
          <Icon name="file" size={32} className="text-primary" />
          <p className="font-display text-xl font-bold">Drop your PDF here</p>
          <p className="-mt-2 text-sm text-muted">
            {focus ? "PDF with selectable text · up to 1,000 pages and 50 MiB"
              : "PDF with selectable text · up to 20 pages and 8 MiB"}
          </p>
          <input
            ref={inputRef}
            id={`${uid}-file`}
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            tabIndex={-1}
            aria-label="PDF file"
            onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }}
          />
          <button type="button" disabled={busy} onClick={() => inputRef.current?.click()} className={btnSecondary}>
            <Icon name="upload" size={18} />
            Choose a PDF file
          </button>
          {file && (
            <p className="flex max-w-full items-center gap-2 rounded-xl bg-idle-bg px-3 py-2 text-sm">
              <Icon name="file" size={16} />
              <span className="min-w-0"><strong className="break-all">{file.name}</strong> ({mb(file.size)})</span>
              <button type="button" className="min-h-11 px-2 font-semibold underline" disabled={busy}
                onClick={() => { setFile(null); setError(null); setCanTryCached(false); announce("PDF removed."); }}>
                Remove
              </button>
            </p>
          )}
        </div>

        <button type="button" onClick={analyze} disabled={!file || busy} className={`mt-5 w-full ${btnPrimary}`}>
          {pending === "upload" ? "Analysing…" : "Analyse this PDF"}
        </button>

        {busy && (
          <div className="mt-4">
            <div className="h-2 overflow-hidden rounded-full border border-line bg-idle-bg" aria-hidden="true">
              <div className="indeterminate-bar h-full w-1/4 rounded-full bg-primary" />
            </div>
            <p className="mt-2 text-sm text-muted">
              {pending === "cached" ? "Looking for a saved analysis…" : "Reading the PDF and finding the relevant passages. This may take a moment."}
            </p>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-2xl border-2 border-danger-fg bg-danger-bg px-4 py-3 text-danger-fg" role="group" aria-label="Upload problem">
            <p className="flex items-start gap-2 font-semibold">
              <Icon name="alert" size={20} className="mt-0.5" />
              <span>{error}</span>
            </p>
            {canTryCached && file && (
              <button type="button" onClick={loadCached} disabled={busy} className={`mt-3 ${btnPrimary}`}>
                Load previously analyzed results for this document
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
