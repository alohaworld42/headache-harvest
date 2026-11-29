/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Operator details rendered into the privacy page. */
  readonly VITE_LEGAL_NAME?: string;
  readonly VITE_LEGAL_ADDRESS?: string;
  readonly VITE_LEGAL_EMAIL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
