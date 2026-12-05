/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_WENOTE_CLIENT_VERSION?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
