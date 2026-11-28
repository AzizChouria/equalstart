/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  /** "1" → api/client.ts serves canned fixtures instead of calling the backend. */
  readonly VITE_FIXTURES?: string;
}
