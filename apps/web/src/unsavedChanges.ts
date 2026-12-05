import { useLayoutEffect } from 'react';
import { askAction } from './actionDialog';

const discardMessage = '放弃尚未保存的编辑？';
let asking = false;

export async function confirmDiscardEdits() {
  // A second close or file switch must not act on the first request's answer.
  if (asking) return false;
  asking = true;
  try {
    return await askAction(discardMessage, '放弃编辑');
  } finally {
    asking = false;
  }
}

export function useBeforeUnload(dirty: boolean) {
  useLayoutEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = discardMessage;
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
}
