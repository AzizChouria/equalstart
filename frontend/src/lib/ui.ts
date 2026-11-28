// Shared class vocabulary so every button, input and panel looks and behaves the same on every screen.
// Elevation is declared once: panels use a border; only the primary button carries a soft offset shadow.
// Touch targets are at least 44px tall.
const BTN =
  "inline-flex min-h-12 touch-manipulation items-center justify-center gap-2 rounded-xl px-6 py-2 font-semibold transition-[background-color,box-shadow,transform] duration-150 disabled:cursor-not-allowed disabled:opacity-50 enabled:active:translate-y-px";

export const btnPrimary = `${BTN} bg-primary text-primary-fg shadow-[0_6px_16px_-6px_rgb(67_56_202/0.55)] enabled:hover:bg-primary-hover`;
export const btnSecondary = `${BTN} border-2 border-primary bg-surface text-primary enabled:hover:bg-primary-soft`;

/** Text input / textarea. */
export const field =
  "w-full min-h-12 rounded-xl border-2 border-control bg-surface px-3.5 py-2 transition-colors duration-150 hover:border-primary disabled:opacity-60";

/** A surface: one border, no shadow. */
export const panel = "rounded-2xl border border-line bg-surface p-5 sm:p-7";

/** Screen title, lead paragraph, section title. */
export const h1 = "font-display text-4xl font-bold tracking-tight text-balance sm:text-5xl";
export const lead = "mt-3 max-w-prose text-lg text-muted";
export const h2 = "font-display text-xl font-bold tracking-tight text-balance";
