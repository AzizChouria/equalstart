// The chat's own words (buttons, labels, hints) in the student's explanation language. A plain dictionary, no library.
// Ana's messages and chip labels come from the server already translated. Anything outside a LanguageProvider, and any
// language without an entry here (Arabic), is in English.
import { createContext, useContext, useMemo } from "react";

const en = {
  mentor: "your study mentor", messages: "Messages", conversation: "Conversation with Ana", ana: "Ana", you: "You",
  quick_replies: "Quick replies", message_ana: "Message Ana", enter_hint: "Enter sends, Shift+Enter starts a new line.",
  write_here: "Write to Ana…", send: "Send", retry: "Retry",
  typing: "Ana is typing", still_working: "Still working on it…",
  planning: "Ana is writing your plan…", planning_note: "It is based on your answers. This can take a few more seconds.",
  building: "Ana is preparing the next step…", building_note: "She is working on your questions or your diagnosis. This can take several seconds.",
  model_down: "Model unavailable — buttons still work.",
  err_timeout: "Ana took too long to answer. Retry sends the same message again, so nothing is done twice.",
  err_provider: "Ana's model had a problem. Retry sends the same message again.",
  err_unreachable: "We couldn't reach the server. Check that it is running, then try again.",
  question: "Question", lesson: "Lesson", lesson_practice: "Lesson and practice", practice: "Practice", fresh: "Fresh question",
  submit: "Submit answer", saving: "Saving…", idk: "I don’t know yet", recorded: "Answer recorded. Ana will comment next.",
  legend: "1 = not at all, 5 = very confident.",
  pdfs: "Course PDFs (optional)", add_pdf: "Add a PDF for {name}", pdf_added: "PDF added: {title}", cancel: "Cancel",
  continue_one: "Continue with 1 PDF", continue_many: "Continue with {n} PDFs", continue_none: "Add a PDF to continue",
  pdf_for: "{name}: PDF (optional)", drop: "Drop your PDF here", choose: "Choose a PDF file", remove: "Remove",
  pdf_limit: "PDF with selectable text · up to 1,000 pages and 50 MiB", analyse: "Analyse this PDF", analysing: "Analysing…",
  reading_pdf: "Reading the PDF and finding the relevant passages. This may take a moment.", looking_saved: "Looking for a saved analysis…",
  open_title: "In your own words", open_label: "What happens here?", open_placeholder: "Explain it in your own words…",
  open_note: "Not graded. An AI reads it; it never changes your results.", open_send: "Send my explanation",
  term_bridge: "Term bridge",
  checkpoint: "Checkpoint reached: {name}", checkpoint_note: "You answered the fresh question right.",
  notes: "Ana's notes", notes_hint: "A working idea, not a result.", notes_confidence: "Confidence", notes_next: "Testing next",
  low: "low", medium: "medium", high: "high",
  probe_foundation: "the basic idea", probe_notation: "notation", probe_terminology: "the German word", probe_transfer: "a new situation",
  ai_read: "AI-read, not graded", ai_read_title: "Your explanation: {name}", ai_unread: "Saved, but not read: the model was not available.",
  reading_yes: "Seems to understand the idea", reading_partly: "Seems to understand part of it",
  reading_no: "The idea does not seem clear yet", reading_unclear: "Not clear enough to say", misconception: "Possible misconception",
  effect_supports: "Fits the graded answers.", effect_softens: "Does not fit the graded answers. They still decide the result, but it is less certain.",
} as const;

export type UiKey = keyof typeof en;
type Dictionary = Record<UiKey, string>;

const fr: Dictionary = {
  mentor: "ta mentore", messages: "Messages", conversation: "Conversation avec Ana", ana: "Ana", you: "Toi",
  quick_replies: "Réponses rapides", message_ana: "Écrire à Ana", enter_hint: "Entrée pour envoyer, Maj+Entrée pour aller à la ligne.",
  write_here: "Écris à Ana…", send: "Envoyer", retry: "Réessayer",
  typing: "Ana écrit", still_working: "Encore un instant…",
  planning: "Ana écrit ton plan…", planning_note: "Il s'appuie sur tes réponses. Cela peut prendre encore quelques secondes.",
  building: "Ana prépare la suite…", building_note: "Elle travaille sur tes questions ou ton bilan. Cela peut prendre plusieurs secondes.",
  model_down: "Modèle indisponible — les boutons fonctionnent toujours.",
  err_timeout: "Ana a mis trop de temps à répondre. Réessayer renvoie le même message, rien n'est fait deux fois.",
  err_provider: "Le modèle d'Ana a eu un problème. Réessayer renvoie le même message.",
  err_unreachable: "Le serveur ne répond pas. Vérifie qu'il est démarré, puis réessaie.",
  question: "Question", lesson: "Leçon", lesson_practice: "Leçon et entraînement", practice: "Entraînement", fresh: "Nouvelle question",
  submit: "Valider ma réponse", saving: "Enregistrement…", idk: "Je ne sais pas encore", recorded: "Réponse enregistrée. Ana va la commenter.",
  legend: "1 = pas du tout, 5 = très à l'aise.",
  pdfs: "PDF de cours (facultatif)", add_pdf: "Ajouter un PDF pour {name}", pdf_added: "PDF ajouté : {title}", cancel: "Annuler",
  continue_one: "Continuer avec 1 PDF", continue_many: "Continuer avec {n} PDF", continue_none: "Ajoute un PDF pour continuer",
  pdf_for: "{name} : PDF (facultatif)", drop: "Dépose ton PDF ici", choose: "Choisir un fichier PDF", remove: "Retirer",
  pdf_limit: "PDF avec texte sélectionnable · jusqu'à 1 000 pages et 50 Mio", analyse: "Analyser ce PDF", analysing: "Analyse en cours…",
  reading_pdf: "Lecture du PDF et recherche des passages utiles. Cela peut prendre un moment.", looking_saved: "Recherche d'une analyse enregistrée…",
  open_title: "Avec tes propres mots", open_label: "Que se passe-t-il ici ?", open_placeholder: "Explique avec tes propres mots…",
  open_note: "Ce n'est pas noté. Une IA le lit, et cela ne change jamais tes résultats.", open_send: "Envoyer mon explication",
  term_bridge: "Lien entre les termes",
  checkpoint: "Étape franchie : {name}", checkpoint_note: "Tu as répondu juste à la nouvelle question.",
  notes: "Notes d'Ana", notes_hint: "Une idée de travail, pas un résultat.", notes_confidence: "Confiance", notes_next: "À tester ensuite",
  low: "faible", medium: "moyenne", high: "élevée",
  probe_foundation: "l'idée de base", probe_notation: "la notation", probe_terminology: "le mot allemand", probe_transfer: "une nouvelle situation",
  ai_read: "Lu par une IA, non noté", ai_read_title: "Ton explication : {name}", ai_unread: "Enregistré, mais pas lu : le modèle n'était pas disponible.",
  reading_yes: "L'idée semble comprise", reading_partly: "L'idée semble en partie comprise",
  reading_no: "L'idée ne semble pas encore claire", reading_unclear: "Pas assez clair pour le dire", misconception: "Confusion possible",
  effect_supports: "Cela va dans le sens des réponses corrigées.",
  effect_softens: "Cela ne va pas dans le sens des réponses corrigées. Elles décident toujours du résultat, mais il est moins certain.",
};

const de: Dictionary = {
  mentor: "deine Lernmentorin", messages: "Nachrichten", conversation: "Unterhaltung mit Ana", ana: "Ana", you: "Du",
  quick_replies: "Schnellantworten", message_ana: "Nachricht an Ana", enter_hint: "Enter sendet, Umschalt+Enter beginnt eine neue Zeile.",
  write_here: "Schreib Ana …", send: "Senden", retry: "Erneut versuchen",
  typing: "Ana schreibt", still_working: "Einen Moment noch …",
  planning: "Ana schreibt deinen Plan …", planning_note: "Er beruht auf deinen Antworten. Das kann noch ein paar Sekunden dauern.",
  building: "Ana bereitet den nächsten Schritt vor …", building_note: "Sie arbeitet an deinen Fragen oder deiner Auswertung. Das kann einige Sekunden dauern.",
  model_down: "Modell nicht erreichbar — die Buttons funktionieren weiter.",
  err_timeout: "Ana hat zu lange gebraucht. Beim erneuten Versuch wird dieselbe Nachricht gesendet, es passiert also nichts doppelt.",
  err_provider: "Anas Modell hatte ein Problem. Beim erneuten Versuch wird dieselbe Nachricht gesendet.",
  err_unreachable: "Der Server ist nicht erreichbar. Prüfe, ob er läuft, und versuche es dann noch einmal.",
  question: "Frage", lesson: "Lektion", lesson_practice: "Lektion und Übung", practice: "Übung", fresh: "Neue Frage",
  submit: "Antwort abgeben", saving: "Wird gespeichert …", idk: "Ich weiß es noch nicht", recorded: "Antwort gespeichert. Ana meldet sich gleich dazu.",
  legend: "1 = gar nicht, 5 = sehr sicher.",
  pdfs: "Kurs-PDFs (freiwillig)", add_pdf: "PDF für {name} hinzufügen", pdf_added: "PDF hinzugefügt: {title}", cancel: "Abbrechen",
  continue_one: "Mit 1 PDF weiter", continue_many: "Mit {n} PDFs weiter", continue_none: "Füge ein PDF hinzu, um weiterzumachen",
  pdf_for: "{name}: PDF (freiwillig)", drop: "PDF hier ablegen", choose: "PDF-Datei auswählen", remove: "Entfernen",
  pdf_limit: "PDF mit auswählbarem Text · bis 1.000 Seiten und 50 MiB", analyse: "Dieses PDF analysieren", analysing: "Wird analysiert …",
  reading_pdf: "Das PDF wird gelesen und nach passenden Stellen durchsucht. Das kann etwas dauern.", looking_saved: "Suche nach einer gespeicherten Analyse …",
  open_title: "In deinen eigenen Worten", open_label: "Was passiert hier?", open_placeholder: "Erkläre es mit deinen eigenen Worten …",
  open_note: "Wird nicht bewertet. Eine KI liest es, und es ändert nie deine Ergebnisse.", open_send: "Erklärung senden",
  term_bridge: "Begriffsbrücke",
  checkpoint: "Etappe geschafft: {name}", checkpoint_note: "Du hast die neue Frage richtig beantwortet.",
  notes: "Anas Notizen", notes_hint: "Eine Arbeitshypothese, kein Ergebnis.", notes_confidence: "Sicherheit", notes_next: "Als Nächstes",
  low: "niedrig", medium: "mittel", high: "hoch",
  probe_foundation: "die Grundidee", probe_notation: "die Schreibweise", probe_terminology: "der Fachbegriff", probe_transfer: "eine neue Situation",
  ai_read: "Von einer KI gelesen, nicht bewertet", ai_read_title: "Deine Erklärung: {name}", ai_unread: "Gespeichert, aber nicht gelesen: Das Modell war nicht erreichbar.",
  reading_yes: "Die Idee scheint verstanden", reading_partly: "Die Idee scheint teilweise verstanden",
  reading_no: "Die Idee scheint noch nicht klar", reading_unclear: "Nicht klar genug für eine Aussage", misconception: "Mögliches Missverständnis",
  effect_supports: "Passt zu den bewerteten Antworten.",
  effect_softens: "Passt nicht zu den bewerteten Antworten. Sie bestimmen weiterhin das Ergebnis, es ist aber weniger sicher.",
};

const UI: Record<string, Dictionary> = { en, fr, de };

/** The language the interface really uses (Arabic falls back to English). */
export const uiLanguage = (language: string) => (language in UI ? language : "en");

export type Translate = (key: UiKey, values?: Record<string, string | number>) => string;
export const translator = (language: string): Translate => (key, values = {}) =>
  UI[uiLanguage(language)][key].replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));

const LanguageContext = createContext("en");
export const LanguageProvider = LanguageContext.Provider;

export function useT(): Translate {
  const language = useContext(LanguageContext);
  return useMemo(() => translator(language), [language]);
}
