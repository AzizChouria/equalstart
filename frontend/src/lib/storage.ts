// localStorage wrappers that never throw (private mode, blocked storage, quota).
export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

/** Remove every key that starts with `prefix`. */
export function removeByPrefix(prefix: string): void {
  try {
    Object.keys(window.localStorage).filter((key) => key.startsWith(prefix)).forEach((key) => window.localStorage.removeItem(key));
  } catch {
    /* storage unavailable: there is nothing to remove */
  }
}

export function saveJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable: preference just won't persist */
  }
}
