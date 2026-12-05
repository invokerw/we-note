type Editor = { leave: () => Promise<boolean>; notify: (message: string) => void };
let editor: Editor | undefined;

export function bindCloseEditor(current: Editor) {
  editor = current;
  return () => { if (editor === current) editor = undefined; };
}

export async function listenForDesktopClose() {
  const win = window.__TAURI__.window?.getCurrentWindow();
  if (!win) return;
  let deciding = false;
  // One listener for the window lifetime, including the gap between notebooks.
  await win.onCloseRequested(async event => {
    if (deciding) {
      event.preventDefault();
      return;
    }
    const current = editor;
    if (!current) return;
    deciding = true;
    try {
      if (await current.leave() && (editor === current || !editor)) return;
    } catch (error) {
      current.notify(String(error));
    } finally {
      deciding = false;
    }
    event.preventDefault();
    if (/Mac/.test(navigator.platform)) {
      await window.__TAURI__.core.invoke('cancel_app_quit', {});
    }
  });
}
