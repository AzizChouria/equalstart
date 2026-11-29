// The fixed words of the differential diagnosis, in the explanation language (anything else falls back to English).
const en = {
  title: "Differential diagnosis", hint: "Decided by your graded answers, not by the AI.",
  open: "Open", likely: "Likely", ruled_out: "Ruled out", testing: "Testing next", later: "The results come after the checks.",
  because: "because", your_answer: "your answer", earlier: "Also checked: {name}",
  concept: "Concept gap", notation: "Java notation gap", terminology: "German term gap",
  application: "Applying it in a new context", insufficient: "Not enough evidence yet",
  right: "right", "not right": "wrong",
  deciding: "Deciding evidence", deciding_hint: "The same skill, shown in two ways.",
  in_foundation_bridge: "In Pascal/{language}", in_foundation: "The basic idea", in_notation: "In Java notation",
  in_terminology: "With the German term", in_transfer: "In a new situation", page: "“{term}” in {title}",
  lang_en: "English", lang_fr: "French", lang_de: "German", lang_ar: "Arabic",
};
export type DxKey = keyof typeof en;

const fr: Record<DxKey, string> = {
  title: "Diagnostic différentiel", hint: "Décidé par tes réponses corrigées, pas par l'IA.",
  open: "Ouverte", likely: "Probable", ruled_out: "Écartée", testing: "Testée ensuite", later: "Les résultats arrivent après les tests.",
  because: "car", your_answer: "ta réponse", earlier: "Aussi vérifié : {name}",
  concept: "Lacune de concept", notation: "Lacune de notation Java", terminology: "Lacune sur le terme allemand",
  application: "L'utiliser dans un nouveau contexte", insufficient: "Pas encore assez d'éléments",
  right: "juste", "not right": "faux",
  deciding: "La preuve décisive", deciding_hint: "La même compétence, sous deux formes.",
  in_foundation_bridge: "En Pascal/{language}", in_foundation: "L'idée de base", in_notation: "En notation Java",
  in_terminology: "Avec le terme allemand", in_transfer: "Dans une nouvelle situation", page: "« {term} » dans {title}",
  lang_en: "anglais", lang_fr: "français", lang_de: "allemand", lang_ar: "arabe",
};

const de: Record<DxKey, string> = {
  title: "Differenzialdiagnose", hint: "Entschieden durch deine bewerteten Antworten, nicht durch die KI.",
  open: "Offen", likely: "Wahrscheinlich", ruled_out: "Ausgeschlossen", testing: "Wird als Nächstes geprüft", later: "Die Ergebnisse kommen nach den Tests.",
  because: "wegen", your_answer: "deine Antwort", earlier: "Auch geprüft: {name}",
  concept: "Lücke beim Konzept", notation: "Lücke bei der Java-Schreibweise", terminology: "Lücke beim deutschen Fachbegriff",
  application: "Anwenden in neuem Zusammenhang", insufficient: "Noch nicht genug Belege",
  right: "richtig", "not right": "falsch",
  deciding: "Der entscheidende Beleg", deciding_hint: "Dieselbe Fähigkeit in zwei Formen.",
  in_foundation_bridge: "In Pascal/{language}", in_foundation: "Die Grundidee", in_notation: "In Java-Schreibweise",
  in_terminology: "Mit dem deutschen Fachbegriff", in_transfer: "In einer neuen Situation", page: "„{term}“ in {title}",
  lang_en: "Englisch", lang_fr: "Französisch", lang_de: "Deutsch", lang_ar: "Arabisch",
};

const TEXT: Record<string, Record<DxKey, string>> = { en, fr, de };

export const dxLanguage = (language: string) => (language in TEXT ? language : "en");
export const dxText = (language: string) => (key: DxKey, values: Record<string, string> = {}) =>
  TEXT[dxLanguage(language)][key].replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? "");
