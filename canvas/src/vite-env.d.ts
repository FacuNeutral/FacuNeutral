/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_DEV_MODE: string;
  readonly VITE_PRODUCTION?: string;
  readonly VITE_CANVAS_SANDBOX?: string;
  readonly VITE_CANVAS_START_EDITING?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
