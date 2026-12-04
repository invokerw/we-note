// Saved files stay on disk across offline periods and restarts. Coalesce notifications from
// this session and let the current sync finish before starting a pass for later edits.
export function savedVaultQueue({ automatic, busy, synchronize }) {
  const pending = new Set();
  let timer;
  function clear() {
    clearTimeout(timer);
    timer = undefined;
    pending.clear();
  }
  function take() {
    const vaults = new Set(pending);
    clear();
    return vaults;
  }
  function flush() {
    timer = undefined;
    if (!automatic()) return clear();
    if (!navigator.onLine || busy() || !pending.size) return;
    void synchronize(take());
  }
  return {
    saved(vault) {
      if (!automatic()) return;
      pending.add(vault);
      if (!navigator.onLine) return;
      clearTimeout(timer);
      timer = setTimeout(flush, 350);
    },
    finished() {
      if (timer === undefined && pending.size) flush();
    },
    clear, take,
  };
}
