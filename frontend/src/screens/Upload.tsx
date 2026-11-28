// Step 2: upload one course PDF → POST /courses. Handles every documented error code.
import { useId, useRef, useState, type DragEvent } from "react";
import { ApiError, uploadCourse } from "../api/client";
import type { CourseFocus, CourseResponse } from "../api/course-types";
import { describeError, isLlmUnavailable, MAX_MENTOR_PDF_BYTES, MAX_PDF_BYTES, NO_SAVED_ANALYSIS, validatePdf } from "../lib/errors";
import { usePrefs } from "../lib/prefs";
import { rememberPdf } from "../lib/localPdf";
import { btnPrimary, btnSecondary, h1, lead } from "../lib/ui";
import { Icon } from "../components/Icon";

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;

interface Props { onCourse: (c: CourseResponse) => void; focus?: CourseFocus; syllabus?: boolean }

export function Upload({ onCourse, focus, syllabus = false }: Props) {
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
    announce("Analysing your PDF. This can take up to a minute.");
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
    <section aria-labelledby={`${uid}-h`} className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start">
      <div>
        <h1 id={`${uid}-h`} className={h1}>{syllabus ? "Add target syllabus" : prerequisite ? `${prerequisite} material` : "Bring your course"}</h1>
        <p className={lead}>
          {syllabus ? "Upload the syllabus of the course you want to take. Its topics will guide your readiness plan."
            : prerequisite
            ? `Upload your course PDF. EqualStart will find pages about ${prerequisite} that help you prepare for ${focus.target}.`
            : "Upload the slides your lecturer actually uses. We read them to show their concepts and supporting slide excerpts."}
        </p>
        {!prerequisite && !syllabus && <ol className="mt-8 flex flex-col gap-5">
          {[
            ["Read", "We find 4–6 concepts in the PDF and keep the slide each one comes from."],
            ["Check", "A few short questions show what you already know — and whether wording or the idea is in the way."],
            ["Bridge", "One focused module closes the gap, then a fresh question proves it."],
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
          {/* A small deck of slides: geometry, not a picture. It fans out while a file is dragged over. */}
          <div aria-hidden="true" data-active={dragging || undefined} className="deck relative h-28 w-40">
            {[-4, 0, 4].map((r, i) => (
              <div
                key={i}
                style={{ rotate: `${r}deg`, zIndex: i === 1 ? 2 : 1 }}
                className={`absolute inset-x-4 top-2 h-24 rounded-xl border-2 ${i === 1 ? "border-primary bg-surface" : "border-control bg-primary-soft"}`}
              >
                {i === 1 && (
                  <div className="flex h-full flex-col gap-2 p-3">
                    <div className="h-2.5 w-1/2 rounded-full bg-primary" />
                    <div className="h-1.5 w-5/6 rounded-full bg-line" />
                    <div className="h-1.5 w-2/3 rounded-full bg-line" />
                    <div className="mt-auto self-end rounded-md bg-band px-1.5 font-mono text-[10px] font-bold text-band-fg">23</div>
                  </div>
                )}
              </div>
            ))}
          </div>
          <p className="font-display text-xl font-bold">Drop your PDF here</p>
          <p className="-mt-2 text-sm text-muted">
            {focus ? "PDF with selectable text · up to 1,000 pages and 50 MiB"
              : `Text you can select (slides or a script), up to ${mb(byteLimit)}. A few slides of one topic work best.`}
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
              <span className="min-w-0">Selected: <strong className="break-all">{file.name}</strong> ({mb(file.size)})</span>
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
