// App shell: skip link, the studio band (brand, "Demo fixtures" badge, a11y controls, journey track), main region.
import { useEffect, useRef, type ReactNode } from "react";
import { usingFixtures } from "../api/client";
import { A11yControls } from "./A11yControls";
import { StepBar } from "./StepBar";
import type { StepId } from "../lib/steps";

interface Props {
  step?: StepId;
  reachable?: (id: StepId) => boolean;
  onGo?: (id: StepId) => void;
  children: ReactNode;
  learningDone?: boolean;
  /** Extra header control, next to the accessibility controls. */
  action?: ReactNode;
}

/** The "equals" mark: two bars — an even start — drawn as geometry. */
function BrandMark() {
  return (
    <svg width="34" height="34" viewBox="0 0 28 28" aria-hidden="true" focusable="false">
      <rect width="28" height="28" rx="8" fill="var(--band-fg)" />
      <rect x="7" y="9" width="14" height="3.2" rx="1.6" fill="var(--primary)" />
      <rect x="7" y="15.8" width="14" height="3.2" rx="1.6" fill="var(--primary)" />
    </svg>
  );
}

export function Shell({ step, reachable, onGo, children, learningDone = false, action }: Props) {
  const mainRef = useRef<HTMLElement>(null);
  const first = useRef(true);

  // Move focus to the new screen when the step changes (not on first load).
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    mainRef.current?.focus();
  }, [step]);

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-fg">
        Skip to main content
      </a>
      <header className="on-band bg-band text-band-fg">
        <div className={`mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 pt-4 sm:px-6 ${step ? "" : "pb-4"}`}>
          <div className="flex items-center gap-3">
            <BrandMark />
            <div className="leading-tight">
              <span translate="no" className="block font-display text-xl font-bold tracking-tight">EqualStart AI</span>
              <span className="hidden text-sm text-band-muted sm:block">Recognize what you know · bridge the gap · prove it</span>
            </div>
            {usingFixtures && (
              <span className="rounded-md border-2 border-warn-line bg-warn-bg px-2 py-0.5 text-sm font-bold text-warn-fg">
                Demo fixtures
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {action}
            <A11yControls />
          </div>
        </div>
        {step && reachable && onGo && (
          <div className="mx-auto max-w-6xl px-4 pb-5 pt-5 sm:px-6">
            <StepBar current={step} reachable={reachable} onGo={onGo} learningDone={learningDone} />
          </div>
        )}
      </header>
      <main key={step} id="main" ref={mainRef} tabIndex={-1} className="screen-in mx-auto max-w-6xl px-4 pb-20 pt-10 sm:px-6">
        {children}
      </main>
    </>
  );
}
