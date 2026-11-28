// Tiny Markdown subset for prompts/feedback: paragraphs, ``` code fences, `inline code`, **bold** (as a highlighter
// mark on key terms). Content is rendered as React text nodes (never as HTML), so it can't inject markup.
// Code fences render as an editor pane with line numbers and light Java highlighting.
import { Fragment, type ReactNode } from "react";

export function inline(text: string): ReactNode[] {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map((part, i) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2)
      return (
        <code key={i} translate="no" className="rounded-md bg-primary-soft px-1.5 py-0.5 font-mono text-[0.9em] text-ink">
          {highlight(part.slice(1, -1), false)}
        </code>
      );
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={i} className="mark font-bold">{part.slice(2, -2)}</strong>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

const KEYWORDS = new Set(["int", "while", "if", "else", "for", "return", "boolean", "true", "false", "new", "void", "class", "public", "static"]);
const FUNCS = new Set(["readInt", "write"]); // MiniJava course helpers

/** Split one line of Java into coloured tokens. `pane` = inside the dark editor pane (inline code stays plain). */
function highlight(line: string, pane = true): ReactNode[] {
  if (!pane) return [line];
  return line.split(/(\b\d+\b|\b[A-Za-z_]\w*\b|:=|==|!=|<=|>=|[=<>+\-*/])/g).map((t, i) => {
    if (!t) return null;
    if (/^\d+$/.test(t)) return <span key={i} className="tok-num">{t}</span>;
    if (KEYWORDS.has(t)) return <span key={i} className="tok-kw">{t}</span>;
    if (FUNCS.has(t)) return <span key={i} className="tok-fn">{t}</span>;
    if (/^(:=|==|!=|<=|>=|[=<>+\-*/])$/.test(t)) return <span key={i} className="tok-op">{t}</span>;
    return <Fragment key={i}>{t}</Fragment>;
  });
}

function CodePane({ code }: { code: string }) {
  const lines = code.replace(/\n$/, "").split("\n");
  return (
    <pre translate="no" tabIndex={0} aria-label="Code" className="code-pane overflow-x-auto rounded-xl px-0 py-3 font-mono text-[0.92rem] leading-7">
      {lines.map((l, i) => (
        <div key={i} className="flex">
          <span aria-hidden="true" className="ln w-10 shrink-0 pr-3 text-right">{i + 1}</span>
          <span className="pr-4">{highlight(l)}</span>
        </div>
      ))}
    </pre>
  );
}

export function Markdown({ text }: { text: string }) {
  const blocks = text.split(/```[a-z]*\n?/);
  return (
    <div className="flex flex-col gap-3">
      {blocks.map((block, i) =>
        i % 2 === 1 ? (
          <CodePane key={i} code={block} />
        ) : (
          block.split(/\n{2,}/).filter((para) => para.trim()).map((para, j) => <p key={`${i}-${j}`}>{inline(para.trim())}</p>)
        ),
      )}
    </div>
  );
}
