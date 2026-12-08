import { lazy, useLayoutEffect, useRef, useState } from 'react';

export const TemplateDialog = lazy(() => import("./TemplateDialog"));

export type TemplateRequest = {path: string; period?: string; now: Date; scope: string};

export function useTemplateCreation(scope: string) {
  const [request, setRequest] = useState<TemplateRequest | null>(null);
  const waiting = useRef<((text: string | null) => void) | undefined>(undefined);
  function close(text: string | null = null) {
    waiting.current?.(text);
    waiting.current = undefined;
    setRequest(null);
  }
  useLayoutEffect(() => {
    setRequest(null);
    return () => { waiting.current?.(null); waiting.current = undefined; };
  }, [scope]);
  return {
    request: request?.scope === scope ? request : null, close,
    document(folder: string) { setRequest({path: folder + '未命名.md', now: new Date(), scope}); },
    journal(path: string, period: string) {
      return new Promise<string | null>(resolve => {
        waiting.current?.(null);
        waiting.current = resolve;
        setRequest({path, period, now: new Date(), scope});
      });
    },
  };
}
