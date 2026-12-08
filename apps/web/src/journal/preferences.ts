import { useEffect, useMemo, useReducer } from "react";
import { defaultJournalDirectory, journalDirectory } from "./files";

const visibilityKey = "wenote-journal-visible";

export function useJournalPreferences(scope?: string) {
  const folderKey = scope && `wenote-journal-folder:${scope}`;
  const [revision, refresh] = useReducer(n => n + 1, 0);
  const preferences = useMemo(() => {
    try {
      const stored = folderKey && localStorage.getItem(folderKey);
      return {
        visible: localStorage.getItem(visibilityKey) !== "false",
        directory: journalDirectory(stored ?? defaultJournalDirectory),
      };
    } catch { return {visible: true, directory: defaultJournalDirectory}; }
  }, [folderKey, revision]);
  useEffect(() => {
    function changed(event: StorageEvent) {
      if (!event.key || event.key === folderKey || event.key === visibilityKey) refresh();
    }
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [folderKey]);
  function store(key: string, value: string) {
    try { localStorage.setItem(key, value); }
    catch { throw Error("无法保存日历设置，请检查本地存储是否可用"); }
    refresh();
  }
  return {
    ...preferences,
    ready: !!folderKey,
    setVisible: (visible: boolean) => store(visibilityKey, String(visible)),
    setDirectory: (directory: string) => {
      if (!folderKey) throw Error("请先打开笔记库");
      store(folderKey, journalDirectory(directory));
    },
  };
}
export type JournalPreferences = ReturnType<typeof useJournalPreferences>;
