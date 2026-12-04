import { useCallback, useEffect, useState } from "react";

type Message = { text: string; kind?: "success" };
export type NotifyWorkspace = (text: string, kind?: Message["kind"]) => void;

export function useWorkspaceMessage() {
  const [message, setMessage] = useState<Message | null>(null);
  const notify = useCallback<NotifyWorkspace>((text, kind) => {
    setMessage(text ? { text, kind } : null);
  }, []);

  useEffect(() => {
    if (message?.kind !== "success") return;
    const timer = window.setTimeout(() => {
      setMessage(current => current === message ? null : current);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [message]);

  return [message?.text ?? "", notify] as const;
}
