/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_KOFI_HANDLE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
