// The journey, in order. Only the first three screens exist; the rest are placeholders.
export const STEPS = [
  { id: "onboarding", label: "Onboarding", built: true },
  { id: "upload", label: "Upload", built: true },
  { id: "analysis", label: "Analysis", built: true },
  { id: "diagnostic", label: "Diagnostic", built: false },
  { id: "priorities", label: "Priorities", built: false },
  { id: "learn", label: "Learn", built: false },
  { id: "progress", label: "Progress", built: false },
] as const;

export type StepId = (typeof STEPS)[number]["id"];
