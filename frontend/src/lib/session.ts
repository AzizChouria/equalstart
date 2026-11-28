// Resume support: what must survive a reload. sessionStorage (cleared when the tab closes), never throws.
// Holds ids and the onboarding profile only — the course and the student are re-fetched from the API.
import type { Profile } from "./profile";

const KEY = "equalstart.session.v1";

export interface SavedSession {
  profile: Profile | null;
  courseId: string | null;
  studentId: string | null;
}

export function loadSession(): SavedSession {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as Partial<SavedSession>) : {};
    return { profile: v.profile ?? null, courseId: v.courseId ?? null, studentId: v.studentId ?? null };
  } catch {
    return { profile: null, courseId: null, studentId: null };
  }
}

export function saveSession(s: SavedSession): void {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable: reload just starts over */
  }
}

export function clearSession(): void {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
