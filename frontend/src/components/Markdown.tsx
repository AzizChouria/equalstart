// Tiny Markdown subset for prompts/feedback: paragraphs, ``` code fences, `inline code`, **bold**.
// Content is rendered as React text nodes (never as HTML), so it can't inject markup.
import { Fragment, type ReactNode } from "react";

export function inline(text: string): ReactNode[] {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map((part, i) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2)
      return <code key={i} translate="no" className="rounded bg-idle-bg px-1 py-0.5 font-mono text-[0.95em]">{part.slice(1, -1)}</code>;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={i}>{part.slice(2, -2)}</strong>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

export function Markdown({ text }: { text: string }) {
  const blocks = text.split(/```[a-z]*\n?/);
  return (
    <div className="flex flex-col gap-3">
      {blocks.map((block, i) =>
        i % 2 === 1 ? (
          <pre key={i} translate="no" className="overflow-x-auto rounded-md border border-line bg-idle-bg p-3 font-mono text-sm" tabIndex={0} aria-label="Code">
            {block.replace(/\n$/, "")}
          </pre>
        ) : (
          block.split(/\n{2,}/).filter((para) => para.trim()).map((para, j) => <p key={`${i}-${j}`}>{inline(para.trim())}</p>)
        ),
      )}
    </div>
  );
}
