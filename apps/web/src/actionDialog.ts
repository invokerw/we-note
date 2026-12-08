import './actionDialog.css';

// The same top-layer dialog works in React settings and the static sync client.
export function askAction(message: string, action: string, mode: boolean | 'confirm' = false, cancelLabel = '取消'): Promise<boolean> {
  const dialog = document.createElement('dialog');
  dialog.className = 'action-dialog';
  dialog.setAttribute('aria-label', action);
  const text = document.createElement('p');
  text.textContent = message;
  const form = document.createElement('form');
  form.method = 'dialog';
  if (mode !== true) {
    const cancel = document.createElement('button');
    cancel.textContent = cancelLabel;
    cancel.value = 'cancel';
    cancel.autofocus = true;
    form.append(cancel);
  }
  const submit = document.createElement('button');
  submit.textContent = action;
  submit.className = mode === false ? 'destructive' : 'acknowledge';
  submit.value = 'accept';
  form.append(submit);
  dialog.append(text, form);
  document.body.append(dialog);
  return new Promise(resolve => {
    dialog.oncancel = event => { event.preventDefault(); dialog.close('cancel'); };
    dialog.onclose = () => { dialog.remove(); resolve(dialog.returnValue === 'accept'); };
    dialog.showModal();
  });
}

export function confirmJournalCreation(path: string) {
  return askAction(`创建这篇笔记？\n${path}`, '创建笔记', 'confirm');
}
