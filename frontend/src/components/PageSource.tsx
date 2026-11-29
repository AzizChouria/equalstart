import { useEffect, useState } from "react";
import type { PageEvidence } from "../api/course-types";
import { readPdf } from "../lib/localPdf";

export function PageSource({ title, courseId, evidence }: { title: string; courseId?: string | null; evidence: PageEvidence }) {
  const [local, setLocal] = useState<{ courseId: string; url: string } | null>(null);

  useEffect(() => {
    if (!courseId) return;
    let disposed = false;
    let url: string | undefined;
    void readPdf(courseId).then((pdf) => {
      if (!pdf || disposed) return;
      url = URL.createObjectURL(pdf);
      setLocal({ courseId, url });
    }).catch(() => { /* The saved citation remains readable if local storage is unavailable. */ });
    return () => {
      disposed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [courseId]);

  return (
    <details className="mt-3 rounded-lg border border-line p-3">
      <summary className="cursor-pointer font-semibold">
        {title} · PDF page {evidence.pdf_page}{evidence.source_slide ? ` (slide ${evidence.source_slide})` : ""}
      </summary>
      <blockquote className="mt-2 text-sm text-muted">{evidence.excerpt}</blockquote>
      {local && local.courseId === courseId && (
        <a href={`${local.url}#page=${evidence.pdf_page}`} target="_blank" rel="noopener"
          className="mt-2 inline-block font-semibold text-primary underline">Open PDF at page {evidence.pdf_page} (new tab)</a>
      )}
    </details>
  );
}
