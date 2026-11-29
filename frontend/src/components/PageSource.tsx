import { useEffect, useState } from "react";
import { getMarkedSlide } from "../api/client";
import type { PageEvidence } from "../api/course-types";
import { useT } from "../lib/i18n";
import { readPdf } from "../lib/localPdf";

export function PageSource({ title, courseId, evidence }: { title: string; courseId?: string | null; evidence: PageEvidence }) {
  const t = useT();
  const [local, setLocal] = useState<{ courseId: string; url: string; pdf: Blob } | null>(null);
  const [marked, setMarked] = useState<{ key: string; blob: Blob } | null>(null);
  const [slide, setSlide] = useState<{ key: string; url: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const key = JSON.stringify([courseId, evidence.pdf_page, evidence.excerpt]);

  useEffect(() => {
    if (!courseId) return;
    let disposed = false;
    let url: string | undefined;
    void readPdf(courseId).then((pdf) => {
      if (!pdf || disposed) return;
      url = URL.createObjectURL(pdf);
      setLocal({ courseId, url, pdf });
    }).catch(() => { /* The saved citation remains readable if local storage is unavailable. */ });
    return () => {
      disposed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [courseId]);

  useEffect(() => {
    if (!marked) return;
    const url = URL.createObjectURL(marked.blob);
    setSlide({ key: marked.key, url });
    return () => URL.revokeObjectURL(url);
  }, [marked]);

  async function highlight() {
    if (!local || local.courseId !== courseId || pending) return;
    setPending(true);
    setError("");
    try { setMarked({ key, blob: await getMarkedSlide(local.courseId, evidence, local.pdf) }); }
    catch (err) { setError(err instanceof Error ? err.message : t("highlight_failed")); }
    finally { setPending(false); }
  }

  return (
    <details className="mt-3 rounded-lg border border-line p-3">
      <summary className="cursor-pointer font-semibold">
        {title} · {t("pdf_page", { n: evidence.pdf_page })}{evidence.source_slide ? ` (${t("slide_n", { n: evidence.source_slide })})` : ""}
      </summary>
      <blockquote className="mt-3 border-l-2 border-primary pl-3 text-sm text-muted">{evidence.excerpt}</blockquote>
      {local && local.courseId === courseId && (
        <div className="mt-2 flex flex-wrap items-center gap-x-4">
          {slide?.key !== key && (
            <button type="button" onClick={() => void highlight()} disabled={pending} className="min-h-11 font-semibold text-primary underline">
              {pending ? t("highlighting") : t("highlight")}
            </button>
          )}
          <a href={`${local.url}#page=${evidence.pdf_page}`} target="_blank" rel="noopener"
            className="inline-flex min-h-11 items-center font-semibold text-primary underline">{t("open_pdf")}</a>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-danger-fg" role="alert">{error}</p>}
      {slide?.key === key && (
        <figure className="mt-3">
          <img src={slide.url} className="h-auto w-full rounded-lg border border-line"
            alt={t("slide_alt", { n: evidence.pdf_page })} />
          <figcaption className="mt-2 text-sm text-muted">{t("highlighted_caption", { n: evidence.pdf_page })}</figcaption>
        </figure>
      )}
    </details>
  );
}
