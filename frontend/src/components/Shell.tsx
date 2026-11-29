// App shell with the brand, skip link, and course navigation.
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { usingFixtures } from "../api/client";
import arenaArtwork from "../assets/quiz-arena.jpg";
import { StepBar } from "./StepBar";
import type { StepId } from "../lib/steps";
import "./mentor-arena.css";

interface Props {
  step?: StepId;
  reachable?: (id: StepId) => boolean;
  onGo?: (id: StepId) => void;
  children: ReactNode;
  learningDone?: boolean;
}

/** The "equals" mark: two bars — an even start — drawn as geometry. */
function BrandMark() {
  return (
    <svg width="34" height="34" viewBox="0 0 28 28" aria-hidden="true" focusable="false">
      <rect width="28" height="28" rx="7" fill="var(--brand-mark-bg)" />
      <rect x="7" y="9" width="14" height="3" rx="1.5" fill="var(--brand-mark-fg)" />
      <rect x="7" y="16" width="14" height="3" rx="1.5" fill="var(--brand-mark-fg)" />
    </svg>
  );
}

export function Shell({ step, reachable, onGo, children, learningDone = false }: Props) {
  const mainRef = useRef<HTMLElement>(null);
  const first = useRef(true);

  // Move focus to the new screen when the step changes (not on first load).
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    mainRef.current?.focus();
  }, [step]);

  return (
    <div className={step ? undefined : "mentor-arena"}>
      {!step && (
        <div className="arena-atmosphere" aria-hidden="true"
          style={{ "--arena-artwork": `url("${arenaArtwork}")` } as CSSProperties}>
          <i /><i /><i />
        </div>
      )}
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-fg">
        Skip to main content
      </a>
      <header className={step ? "on-band bg-band text-band-fg [--brand-mark-bg:var(--band-fg)] [--brand-mark-fg:var(--band)]" :
        "arena-header [--brand-mark-bg:#d6f780] [--brand-mark-fg:#241444]"}>
        <div className={`mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 pt-5 sm:px-8 ${step ? "" : "pb-5"}`}>
          <div className="flex items-center gap-3">
            <BrandMark />
            <div className="leading-tight">
              <span translate="no" className="block font-display text-xl font-bold tracking-tight">EqualStart AI</span>
            </div>
            {usingFixtures && (
              <span className="rounded-md border-2 border-warn-line bg-warn-bg px-2 py-0.5 text-sm font-bold text-warn-fg">
                Demo fixtures
              </span>
            )}
          </div>
        </div>
        {step && reachable && onGo && (
          <div className="mx-auto max-w-6xl px-4 pb-5 pt-5 sm:px-6">
            <StepBar current={step} reachable={reachable} onGo={onGo} learningDone={learningDone} />
          </div>
        )}
      </header>
      <main key={step} id="main" ref={mainRef} tabIndex={-1} className="screen-in mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-8 sm:pt-12">
        {children}
      </main>
    </div>
  );
}
