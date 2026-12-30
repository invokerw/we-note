import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { isPortablePath } from "../entryPaths";
import { defaultJournalDirectory, defaultJournalFormats, journalDirectory, journalKinds, validateJournalFormats, type JournalFormats, type JournalKind } from "./files";
import { defaultTemplates, defaultTemplateDirectory, emptyDefaults } from "./templates";

type Values = Record<string, string | boolean>;
export type ShortcutSettings = { visible: boolean; shortcut: JournalKind };
type Settings = ShortcutSettings & { directory: string; templateDirectory: string; formats: JournalFormats; defaults: Record<JournalKind,string> };
export type JournalSync = (patch?: {seed: Values; changes: Values}) => Promise<Values>;
const initial: Settings = {visible:true, shortcut:"day", directory:defaultJournalDirectory, templateDirectory:defaultTemplateDirectory, formats:defaultJournalFormats, defaults:emptyDefaults};
const kinds = Object.keys(journalKinds) as JournalKind[];
const legacyVisibility = "wenote-journal-shortcuts-visible";

function fields(settings: Settings): Values {
  const result: Values = {visible:settings.visible, shortcut:settings.shortcut, directory:settings.directory, templateDirectory:settings.templateDirectory};
  for (const kind of kinds) {
    result[kind + 'Format'] = settings.formats[kind];
    result[kind + 'Template'] = settings.defaults[kind];
  }
  return result;
}
function difference(before: Values, after: Values): Values {
  return Object.fromEntries(Object.entries(after).filter(([key,value]) => before[key] !== value));
}
function folder(value: unknown, fallback: string) {
  try { return typeof value === 'string' ? journalDirectory(value) : fallback; }
  catch { return fallback; }
}
function settingsOf(values: Values): Settings {
  const directory = folder(values.directory, initial.directory);
  const formats = {...initial.formats}, defaults = {...initial.defaults};
  for (const kind of kinds) {
    const format = values[kind + 'Format'], template = values[kind + 'Template'];
    if (typeof format === 'string') {
      try { validateJournalFormats({...formats, [kind]:format}, directory); formats[kind] = format; }
      catch { /* Keep the default for this period when an older client stored an invalid pattern. */ }
    }
    if (typeof template === 'string' && (template === 'blank' || defaultTemplates.has(template) || (/\.md$/i.test(template) && isPortablePath(template)))) defaults[kind] = template;
  }
  const shortcut = kinds.find(kind => kind === values.shortcut) ?? initial.shortcut;
  return {visible:values.visible !== false, shortcut, directory, templateDirectory:folder(values.templateDirectory,initial.templateDirectory), formats, defaults};
}

function load(scope?: string) {
  let stored, directory, visible = true;
  try {
    visible = localStorage.getItem(legacyVisibility) !== 'false';
    if (scope) {
      directory = localStorage.getItem(`wenote-journal-folder:${scope}`);
      stored = JSON.parse(localStorage.getItem(`wenote-journal-settings:${scope}`) || 'null');
    }
  } catch { /* Private storage or invalid older data can start with defaults. */ }
  const value = fields({...initial, ...stored, directory:stored?.directory ?? directory ?? initial.directory,
    visible:stored?.visible ?? visible, formats:{...initial.formats,...stored?.formats}, defaults:{...initial.defaults,...stored?.defaults}});
  return {settings:settingsOf(value), pending:(stored?.pending ?? {}) as Values, synced:stored?.synced === true};
}

export function useJournalPreferences(scope?: string, remote?: JournalSync, settingsOpen = false) {
  const key = scope && `wenote-journal-settings:${scope}`;
  const [revision, refresh] = useReducer(n => n + 1, 0);
  const cache = useMemo(() => load(scope), [scope, revision]);
  const [attempted, setAttempted] = useState<string>();
  const [syncError, setSyncError] = useState('');
  const transport = useRef(remote);
  transport.current = remote;
  const trigger = useRef<() => void>(() => {});
  function store(data: ReturnType<typeof load>) {
    if (!key) throw Error('请先打开笔记库');
    const raw = JSON.stringify({...data.settings, pending:data.pending, synced:data.synced});
    try {
      if (localStorage.getItem(key) === raw) return;
      localStorage.setItem(key, raw);
    }
    catch { throw Error('无法保存设置，请检查本地存储是否可用'); }
    refresh();
  }
  const connected = !!remote;
  useEffect(() => {
    if (!key) return;
    let active = true, running = false, queued = false;
    setSyncError('');
    async function exchange() {
      if (!active || !transport.current) return;
      const before = load(scope);
      const seed = before.synced ? {} : difference(fields(initial), fields(before.settings));
      const changes = before.pending;
      const writing = Object.keys(seed).length || Object.keys(changes).length;
      const received = await transport.current(writing ? {seed, changes} : undefined);
      if (!active) return;
      const pending = difference(changes, load(scope).pending);
      store({settings:settingsOf({...received,...pending}), pending, synced:true});
      setSyncError('');
    }
    async function sync() {
      if (!active || !connected || !navigator.onLine) return;
      if (running) { queued = true; return; }
      running = true;
      try {
        if (navigator.locks) await navigator.locks.request(key!, exchange);
        else await exchange();
      } catch { if (active) setSyncError('日记设置暂未同步，连接恢复后会重试。'); }
      finally {
        running = false;
        if (active) { setAttempted(scope); if (queued) { queued = false; void sync(); } }
      }
    }
    const visible = () => { if (!document.hidden) void sync(); };
    const changed = (event: StorageEvent) => { if (!event.key || event.key === key || event.key === legacyVisibility || event.key === `wenote-journal-folder:${scope}`) refresh(); };
    trigger.current = sync;
    void sync();
    window.addEventListener('storage', changed);
    window.addEventListener('online', sync);
    window.addEventListener('focus', visible);
    document.addEventListener('visibilitychange', visible);
    const timer = connected ? window.setInterval(visible, 30000) : undefined;
    return () => {
      active = false; trigger.current = () => {};
      window.removeEventListener('storage', changed); window.removeEventListener('online', sync);
      window.removeEventListener('focus', visible); document.removeEventListener('visibilitychange', visible);
      window.clearInterval(timer);
    };
  }, [scope,key,connected]);
  useEffect(() => { if (settingsOpen) trigger.current(); }, [settingsOpen]);
  function update(changes: Values) {
    const latest = load(scope);
    const next = {...fields(latest.settings), ...changes};
    store({settings:settingsOf(next), pending:{...latest.pending,...changes}, synced:latest.synced});
    trigger.current();
  }
  return {
    ...cache.settings,
    ready: !!scope && (!connected || cache.synced || attempted === scope || !navigator.onLine),
    syncError,
    setShortcuts: (changes: Partial<ShortcutSettings>) => update(changes),
    setTemplateDirectory: (directory: string, paths: string[]) => update({templateDirectory:journalDirectory(directory,paths)}),
    setNaming: (directory: string, formats: JournalFormats, defaults: typeof emptyDefaults) => {
      const cleaned = journalDirectory(directory);
      const desired = {...cache.settings, directory:cleaned, formats:validateJournalFormats(formats,cleaned), defaults};
      update(difference(fields(cache.settings),fields(desired)));
    },
  };
}
export type JournalPreferences = ReturnType<typeof useJournalPreferences>;
