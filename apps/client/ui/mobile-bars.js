// The login preview and the open notebook have independent appearance preferences.
export function syncMobileBars(invoke) {
  const root = document.documentElement;
  const entry = document.querySelector('.sync-entry');
  let lastStyle;
  let pending = Promise.resolve();
  function update() {
    const notebook = entry.hidden;
    const dark = notebook ? root.dataset.colorScheme === 'dark' : entry.classList.contains('auth-style-night');
    const surface = notebook ? document.querySelector('#desktop-editor .layout') || root : entry;
    const hex = getComputedStyle(surface).getPropertyValue(notebook ? '--paper' : '--auth-form').trim().slice(1);
    const background = parseInt(hex.length === 3 ? [...hex].map(c => c + c).join('') : hex, 16);
    if (!Number.isFinite(background)) return;
    const style = {dark, background, followSystem: notebook && root.dataset.appearanceMode === 'system'};
    const key = JSON.stringify(style);
    if (key === lastStyle) return;
    lastStyle = key;
    pending = pending.then(() => {
      if (key === lastStyle) return invoke('set_mobile_bars', style);
    }).catch(error => {
      if (key === lastStyle) lastStyle = undefined;
      console.warn('更新系统栏外观失败', error);
    });
  }
  const observer = new MutationObserver(update);
  observer.observe(root, {attributeFilter: ['data-color-scheme', 'data-appearance-mode']});
  observer.observe(entry, {attributeFilter: ['class', 'hidden']});
  observer.observe(document.querySelector('#desktop-editor'), {childList: true});
  window.addEventListener('pageshow', update);
  update();
}
