// Shared class vocabulary so every button, input and panel looks and behaves the same on every screen.
// Elevation is declared once, as a border (no shadows). Touch targets are at least 44px tall.
const BTN =
  "inline-flex min-h-11 touch-manipulation items-center justify-center gap-2 rounded-lg px-5 py-2 font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50";

export const btnPrimary = `${BTN} bg-primary text-primary-fg enabled:hover:bg-primary-hover`;
export const btnSecondary = `${BTN} border-2 border-primary bg-surface text-primary enabled:hover:bg-primary-soft`;

/** Text input / textarea. */
export const field =
  "w-full min-h-11 rounded-lg border border-control bg-surface px-3 py-2 transition-colors duration-150 hover:border-primary disabled:opacity-60";

/** A surface: one border, no shadow. */
export const panel = "rounded-xl border border-line bg-surface p-5 sm:p-6";

/** Screen title and section title. */
export const h1 = "text-3xl font-semibold tracking-tight text-balance";
export const h2 = "text-xl font-semibold tracking-tight text-balance";
