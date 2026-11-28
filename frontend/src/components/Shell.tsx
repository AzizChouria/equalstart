// App shell: skip link, header (brand, "Demo fixtures" badge, a11y controls), step bar, main region.
import { useEffect, useRef, type ReactNode } from "react";
import { usingFixtures } from "../api/client";
import { A11yControls } from "./A11yControls";
import { StepBar } from "./StepBar";
import type { StepId } from "../lib/steps";

interface Props {
  step: StepId;
  reachable: (id: StepId) => boolean;
  onGo: (id: StepId) => void;
  children: ReactNode;
}

export function Shell({ step, reachable, onGo, children }: Props) {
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
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <span translate="no" className="text-lg font-bold text-primary">EqualStart AI</span>
            {usingFixtures && (
              <span className="rounded-md border-2 border-warn-line bg-warn-bg px-2 py-0.5 text-sm font-bold text-warn-fg">
                Demo fixtures
              </span>
            )}
          </div>
          <A11yControls />
        </div>
        <div className="mx-auto max-w-5xl px-4 pb-3">
          <StepBar current={step} reachable={reachable} onGo={onGo} />
        </div>
      </header>
      <main id="main" ref={mainRef} tabIndex={-1} className="mx-auto max-w-5xl px-4 py-6">
        {children}
      </main>
    </>
  );
}
