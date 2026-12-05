import { useSyncExternalStore } from 'react';

export type SiteUpgrade = { required?: boolean; version?: string; current?: string; url?: string };
type Candidate = { version: string; notes?: string; ready: boolean };
type Progress = { received: number; total?: number };
type Info = { current: string; configured: boolean; previous?: string };
type UpdateState = {
  info?: Info;
  candidate?: Candidate;
  policy?: SiteUpgrade;
  origin?: string;
  action?: 'checking' | 'downloading' | 'installing';
  progress?: Progress;
  automatic: boolean;
  checked: boolean;
  editorOpen?: boolean;
  error?: string;
};
const automaticKey = 'wenote-desktop-auto-download';
const interval = 6 * 60 * 60 * 1000;
const listeners = new Set<() => void>();
let state: UpdateState = { automatic: true, checked: false };
let lastCheck = 0;
let checking: Promise<void> | undefined;
export type PrepareEditor = () => Promise<false | (() => boolean)>;
let prepareEditor: PrepareEditor | undefined;
let drainSync: (() => Promise<void>) | undefined;
const invoke = <T>(command: string, args: object = {}) => window.__TAURI__.core.invoke<T>(command, args);
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export const useDesktopUpdate = () => useSyncExternalStore(subscribe, () => state);
function publish(change: Partial<UpdateState>) {
  state = { ...state, ...change };
  for (const fn of listeners) fn();
}

export function meetsVersion(version: string, required?: string) {
  if (!required) return true;
  const triple = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
  if (!triple.test(version) || !triple.test(required)) return false;
  const target = version.split('.').map(BigInt),
    minimum = required.split('.').map(BigInt);
  for (let i = 0; i < 3; i++) if (target[i] !== minimum[i]) return target[i] > minimum[i];
  return true;
}
function siteOrigin(value?: string) {
  try {
    return value && new URL(value).origin;
  } catch {
    return value;
  }
}
export function setSiteUpgrade(value: string, policy?: SiteUpgrade) {
  const origin = siteOrigin(value);
  const newRequired =
    policy?.required &&
    (origin !== state.origin || !state.policy?.required || policy.version !== state.policy.version);
  publish({ origin, policy });
  if (newRequired) void checkDesktopUpdate();
}
export const siteBlocked = (origin?: string) =>
  !!state.info && state.origin === siteOrigin(origin) && !!state.policy?.required;
export const installingDesktopUpdate = () => state.action === 'installing';
export function bindUpdateEditor(prepare: PrepareEditor) {
  prepareEditor = prepare;
  publish({ editorOpen: true });
  return () => {
    if (prepareEditor === prepare) {
      prepareEditor = undefined;
      publish({ editorOpen: false });
    }
  };
}
export function bindUpdateSync(drain: () => Promise<void>) {
  drainSync = drain;
}
export function setAutoDownload(enabled: boolean) {
  localStorage.setItem(automaticKey, String(enabled));
  publish({ automatic: enabled });
  if (enabled && !state.action && state.candidate && !state.candidate.ready)
    void downloadDesktopUpdate();
}
export async function startDesktopUpdates() {
  const info = await invoke<Info>('desktop_update_info').catch(() => null);
  if (!info?.current) return;
  publish({ info, automatic: localStorage.getItem(automaticKey) !== 'false' });
  const due = () => {
    if (!document.hidden && Date.now() - lastCheck >= interval) void checkDesktopUpdate();
  };
  window.setInterval(due, interval);
  window.addEventListener('online', due);
  window.addEventListener('focus', due);
  document.addEventListener('visibilitychange', due);
  void checkDesktopUpdate();
}
function failureState(e: unknown): Partial<UpdateState> {
  if (e && typeof e === 'object' && 'message' in e) {
    const failure: Partial<UpdateState> = { error: String(e.message) };
    if ('invalidated' in e && e.invalidated) failure.candidate = undefined;
    return failure;
  }
  return { error: String(e) };
}
export function checkDesktopUpdate(): Promise<void> | undefined {
  if (checking || state.action || !state.info?.configured) return checking;
  lastCheck = Date.now();
  publish({ action: 'checking', error: undefined });
  checking = (async () => {
    try {
      const candidate = await invoke<Candidate | null>('desktop_update_check');
      publish({ candidate: candidate || undefined, checked: true, action: undefined });
      if (
        candidate &&
        !candidate.ready &&
        state.automatic &&
        meetsVersion(candidate.version, state.policy?.version)
      )
        await downloadDesktopUpdate();
    } catch (e) {
      publish({ action: undefined, ...failureState(e) });
    }
  })().finally(() => {
    checking = undefined;
  });
  return checking;
}
export async function downloadDesktopUpdate() {
  const target = state.candidate;
  if (state.action || !target || target.ready || !meetsVersion(target.version, state.policy?.version))
    return;
  publish({ action: 'downloading', progress: { received: 0 }, error: undefined });
  type ProgressChannel = { onmessage?: (progress: Progress) => void };
  const core = window.__TAURI__.core as typeof window.__TAURI__.core & {
    Channel?: new () => ProgressChannel;
  };
  const progress: ProgressChannel = core.Channel ? new core.Channel() : {};
  progress.onmessage = (value) => {
    if (state.action === 'downloading') publish({ progress: value });
  };
  try {
    await invoke('desktop_update_download', { version: target.version, progress });
    publish({ candidate: { ...target, ready: true }, action: undefined });
  } catch (e) {
    publish({ action: undefined, ...failureState(e) });
  }
}
export async function installDesktopUpdate() {
  const target = state.candidate;
  if (state.action || !target?.ready || !meetsVersion(target.version, state.policy?.version)) return;
  publish({ action: 'installing', error: undefined });
  // The editor can still perform the user's explicit local save until it acknowledges preparation.
  const locked = new Map<HTMLElement, boolean>();
  try {
    const editor = prepareEditor;
    const clean = editor ? await editor() : () => true;
    if (!clean) return;
    for (const el of document.querySelectorAll<HTMLElement>(
      'body > main, #desktop-editor, dialog[open]',
    )) {
      locked.set(el, el.inert);
      el.inert = true;
    }
    await drainSync?.();
    if (editor !== prepareEditor || !clean()) throw Error('笔记在准备更新期间发生变化，请确认并重试');
    if (!meetsVersion(target.version, state.policy?.version))
      throw Error('当前站点需要更高版本，请重新检查');
    await invoke('desktop_update_install', {
      version: target.version,
      minimum: state.policy?.required ? state.policy.version : null,
    });
  } catch (e) {
    publish(failureState(e));
  } finally {
    for (const [el, was] of locked) el.inert = was;
    publish({ action: undefined });
  }
}
