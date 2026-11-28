// Onboarding answers kept in app state. POST /students happens later, once the course exists.
export interface Profile {
  background: string;
  programmingLanguages: string[]; // includes "none" or free-text "other" entries
  spokenLanguages: string[];
  explanationLang: "de" | "en" | "fr" | "ar";
}

export const PROGRAMMING_OPTIONS = ["Pascal", "Python", "C", "Java"] as const;
export const SPOKEN_OPTIONS = ["Deutsch", "English", "Français", "العربية", "Türkçe", "Українська"] as const;
export const EXPLANATION_OPTIONS: { value: Profile["explanationLang"]; label: string }[] = [
  { value: "de", label: "Deutsch" },
  { value: "en", label: "English" },
  { value: "fr", label: "Français" },
  { value: "ar", label: "العربية" },
];
