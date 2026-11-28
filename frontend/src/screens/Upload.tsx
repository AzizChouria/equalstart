// Step 2: upload one course PDF → POST /courses. Handles every documented error code.
import { useId, useRef, useState, type DragEvent } from "react";
import { ApiError, uploadCourse } from "../api/client";
import type { CourseResponse } from "../api/course-types";
import { describeError, isLlmUnavailable, MAX_PDF_BYTES, NO_SAVED_ANALYSIS, validatePdf } from "../lib/errors";
import { usePrefs } from "../lib/prefs";
import { btnPrimary, btnSecondary, h1 } from "../lib/ui";
import { Icon } from "../components/Icon";

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;

interface Props { onCourse: (c: CourseResponse) => void }

export function Upload({ onCourse }: Props) {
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
    const problem = validatePdf(f);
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
      const course = await uploadCourse(file);
      announce("Analysis complete.");
      onCourse(course);
    } catch (e) {
      fail(describeError(e));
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
      onCourse(await uploadCourse(file, { useCached: true }));
    } catch (e) {
      // 404 = no saved analysis for this exact file; keep the button so a later retry is possible.
      fail(e instanceof ApiError && e.status === 404 ? NO_SAVED_ANALYSIS : describeError(e));
      setCanTryCached(isLlmUnavailable(e));
      setPending(null);
    }
  }

  const busy = pending !== null;

  return (
    <section aria-labelledby={`${uid}-h`}>
      <h1 id={`${uid}-h`} className={h1}>Upload your course PDF</h1>
      <p className="mt-2 max-w-prose text-muted">
        One PDF with text you can select (lecture slides or a script excerpt), up to {mb(MAX_PDF_BYTES)}. A few slides of one topic work best.
      </p>

      <div
        onDragOver={(e) => { e.preventDefault(); if (!busy) setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`mt-6 flex max-w-2xl flex-col items-center gap-3 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors duration-150 ${
          dragging ? "border-primary bg-primary-soft" : "border-control bg-surface"
        }`}
      >
        <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary">
          <Icon name="upload" size={24} />
        </span>
        <p className="font-medium">Drag and drop a PDF here, or</p>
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
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className={btnSecondary}
        >
          Choose a PDF file
        </button>
        {file && (
          <p className="flex max-w-full items-center gap-2 rounded-lg bg-idle-bg px-3 py-1.5 text-sm">
            <Icon name="file" size={16} />
            <span className="min-w-0">Selected: <strong className="break-all">{file.name}</strong> ({mb(file.size)})</span>
          </p>
        )}
      </div>

      <div className="mt-4 flex max-w-2xl flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={analyze}
          disabled={!file || busy}
          className={btnPrimary}
        >
          {pending === "upload" ? "Analysing…" : "Analyse this PDF"}
        </button>
      </div>

      {busy && (
        <div className="mt-4 max-w-2xl">
          <div className="h-2 overflow-hidden rounded-full bg-idle-bg border border-line" aria-hidden="true">
            <div className="indeterminate-bar h-full w-1/4 rounded-full bg-primary" />
          </div>
          <p className="mt-2 text-sm text-muted">
            {pending === "cached" ? "Looking for a saved analysis…" : "Reading the PDF and finding the concepts. This can take up to a minute."}
          </p>
        </div>
      )}

      {error && (
        <div className="mt-4 max-w-2xl rounded-xl border border-danger-fg bg-danger-bg px-4 py-3 text-danger-fg" role="group" aria-label="Upload problem">
          <p className="flex items-start gap-2 font-semibold">
            <Icon name="alert" size={20} className="mt-0.5" />
            <span>{error}</span>
          </p>
          {canTryCached && file && (
            <button
              type="button"
              onClick={loadCached}
              disabled={busy}
              className={`mt-3 ${btnPrimary}`}
            >
              Load previously analyzed results for this document
            </button>
          )}
        </div>
      )}
    </section>
  );
}
