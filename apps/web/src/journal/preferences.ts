import { builtins, defaultTemplateDirectory, emptyDefaults } from "./templates";
import { isPortablePath } from "../entryPaths";
import { useEffect, useMemo, useReducer } from "react";
import { defaultJournalDirectory, defaultJournalFormats, journalDirectory, validateJournalFormats, type JournalFormats } from "./files";

// Older versions stored whether the inline month grid was expanded, not toolbar visibility.
const visibilityKey = "wenote-journal-shortcuts-visible";

export function useJournalPreferences(scope?: string) {
  const folderKey = scope && `wenote-journal-folder:${scope}`;
  const settingsKey = scope && `wenote-journal-settings:${scope}`;
  const [revision, refresh] = useReducer(n => n + 1, 0);
  function readPreferences() {
    let visible = true;
    let directory = defaultJournalDirectory;
    let templateDirectory = defaultTemplateDirectory;
    const defaults = {...emptyDefaults};
    try {
      visible = localStorage.getItem(visibilityKey) !== "false";
      const stored = settingsKey && localStorage.getItem(settingsKey);
      if (stored) {
        const settings = JSON.parse(stored);
        directory = journalDirectory(settings.directory);
        const formats = validateJournalFormats({...defaultJournalFormats, ...settings.formats}, directory);
        if (typeof settings.templateDirectory === "string") {
          try { templateDirectory = journalDirectory(settings.templateDirectory); }
          catch { /* Preserve valid naming and template bindings if the directory is damaged. */ }
        }
        for (const kind of Object.keys(defaults) as (keyof JournalFormats)[]) {
          const id = settings.defaults?.[kind];
          if (typeof id === "string" && (builtins.has(id) || (/\.md$/i.test(id) && isPortablePath(id)))) defaults[kind] = id;
        }
        return {visible, directory, formats, templateDirectory, defaults};
      }
    } catch { /* Keep valid preferences and fall back to the older folder setting. */ }
    try {
      const legacy = folderKey && localStorage.getItem(folderKey);
      if (legacy != null) directory = journalDirectory(legacy);
    } catch { /* Storage may be unavailable. */ }
    return {visible, directory, formats: defaultJournalFormats, templateDirectory, defaults};
  }
  const preferences = useMemo(readPreferences, [folderKey, settingsKey, revision]);
  useEffect(() => {
    function changed(event: StorageEvent) {
      if (!event.key || event.key === folderKey || event.key === settingsKey || event.key === visibilityKey) refresh();
    }
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [folderKey, settingsKey]);
  function store(key: string, value: string) {
    try { localStorage.setItem(key, value); }
    catch { throw Error("无法保存设置，请检查本地存储是否可用"); }
    refresh();
  }
  function updateSettings(changes: Partial<Omit<typeof preferences, "visible">>) {
    if (!settingsKey) throw Error("请先打开笔记库");
    // Keep fields saved by the other settings page, including from another tab.
    const {visible, ...current} = readPreferences();
    store(settingsKey, JSON.stringify({...current, ...changes}));
  }
  return {
    ...preferences,
    ready: !!folderKey,
    setVisible: (visible: boolean) => store(visibilityKey, String(visible)),
    setTemplateDirectory: (directory: string, paths: string[]) => {
      updateSettings({templateDirectory: journalDirectory(directory, paths)});
    },
    setNaming: (directory: string, formats: JournalFormats, defaults: typeof emptyDefaults) => {
      const folder = journalDirectory(directory);
      updateSettings({directory: folder, formats: validateJournalFormats(formats, folder), defaults});
    },
  };
}
export type JournalPreferences = ReturnType<typeof useJournalPreferences>;
