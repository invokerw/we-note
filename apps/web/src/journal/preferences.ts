import { useEffect, useMemo, useReducer } from "react";
import { defaultJournalDirectory, defaultJournalFormats, journalDirectory, validateJournalFormats, type JournalFormats } from "./files";

// Older versions stored whether the inline month grid was expanded, not toolbar visibility.
const visibilityKey = "wenote-journal-shortcuts-visible";

export function useJournalPreferences(scope?: string) {
  const folderKey = scope && `wenote-journal-folder:${scope}`;
  const settingsKey = scope && `wenote-journal-settings:${scope}`;
  const [revision, refresh] = useReducer(n => n + 1, 0);
  const preferences = useMemo(() => {
    let visible = true;
    let directory = defaultJournalDirectory;
    try {
      visible = localStorage.getItem(visibilityKey) !== "false";
      const stored = settingsKey && localStorage.getItem(settingsKey);
      if (stored) {
        const settings = JSON.parse(stored);
        directory = journalDirectory(settings.directory);
        const formats = validateJournalFormats({...defaultJournalFormats, ...settings.formats}, directory);
        return {visible, directory, formats};
      }
    } catch { /* Keep valid preferences and fall back to the older folder setting. */ }
    try {
      const legacy = folderKey && localStorage.getItem(folderKey);
      if (legacy != null) directory = journalDirectory(legacy);
    } catch { /* Storage may be unavailable. */ }
    return {visible, directory, formats: defaultJournalFormats};
  }, [folderKey, settingsKey, revision]);
  useEffect(() => {
    function changed(event: StorageEvent) {
      if (!event.key || event.key === folderKey || event.key === settingsKey || event.key === visibilityKey) refresh();
    }
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [folderKey, settingsKey]);
  function store(key: string, value: string) {
    try { localStorage.setItem(key, value); }
    catch { throw Error("无法保存日历设置，请检查本地存储是否可用"); }
    refresh();
  }
  return {
    ...preferences,
    ready: !!folderKey,
    setVisible: (visible: boolean) => store(visibilityKey, String(visible)),
    setNaming: (directory: string, formats: JournalFormats) => {
      if (!settingsKey) throw Error("请先打开笔记库");
      const folder = journalDirectory(directory);
      store(settingsKey, JSON.stringify({directory: folder, formats: validateJournalFormats(formats, folder)}));
    },
  };
}
export type JournalPreferences = ReturnType<typeof useJournalPreferences>;
