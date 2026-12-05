import type { PagePayload, PageReader } from "./webpage";

export const readNativePage: PageReader = async (url, signal, accept) => {
  signal.throwIfAborted();
  const id = crypto.randomUUID();
  const core = window.__TAURI__.core;
  const abort = () => { void core.invoke("model_cancel", { id }).catch(() => {}); };
  signal.addEventListener("abort", abort, { once: true });
  try {
    return await core.invoke<PagePayload>("read_webpage", { id, url, accept });
  } finally {
    signal.removeEventListener("abort", abort);
  }
};
