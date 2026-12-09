import { Button, Checkbox } from 'antd';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { WorkspaceTheme } from './WorkspaceShell';
import { readingHeader } from './readingSession';
import {
  cloudStatus,
  defaultSelection,
  type CloudCopies,
} from './cleanupSelection';
import './localCleanup.css';

type Copy = {
  owner: string;
  key: string;
  vault: string;
  name: string;
  account: string;
  origin: string;
  path: string;
  external: boolean;
  bytes: number;
  risks: string[];
  paused: boolean;
  problem?: string;
  stamp: string;
};
type Preview = { copies: Copy[]; accounts: string[]; stamp: string };
type Session = {
  owner?: string;
  origin: string;
  email: string;
  access: () => Promise<string>;
  drain: () => Promise<unknown>;
  changed: (
    removed: string[],
    resumed?: string,
    folder?: string,
  ) => Promise<void>;
};
type Request = { mode: 'account' | 'device' | 'uninstall'; vault?: string };
const invoke = <T,>(cmd: string, args: object = {}) =>
  window.__TAURI__.core.invoke<T>(cmd, args);
let session: () => Session | undefined = () => undefined;
export function bindLocalCleanup(read: () => Session | undefined) {
  session = read;
}
export function localCleanupOpen() {
  return !!document.querySelector('dialog.local-cleanup[open]');
}
export function openLocalCleanup(mode: Request['mode'], vault?: string) {
  window.dispatchEvent(
    new CustomEvent('wenote-cleanup', { detail: { mode, vault } }),
  );
}
function size(bytes: number) {
  return bytes < 1024
    ? `${bytes} B`
    : bytes < 1048576
      ? `${(bytes / 1024).toFixed(1)} KB`
      : `${(bytes / 1048576).toFixed(1)} MB`;
}
async function identity(s: Session) {
  let owner = s.owner;
  let cloud: CloudCopies = null;
  if (navigator.onLine) {
    try {
      const response = await invoke<{ owner: string; cloud: CloudCopies }>(
        'cleanup_account',
        { origin: s.origin, email: s.email, token: await s.access() },
      );
      owner = response.owner;
      cloud = response.cloud;
    } catch {
      /* Existing local records remain available offline. */
    }
  }
  if (!owner)
    owner = (
      await invoke<{ owner?: string }>('cleanup_account', {
        origin: s.origin,
        email: s.email,
      })
    ).owner;
  if (!owner) throw Error('请联网登录一次以识别此账号的本机副本');
  return { owner, cloud };
}
export async function noticeAfterVaultDelete(vault: string, name: string) {
  const s = session();
  if (!s) return;
  try {
    const owner =
      s.owner ||
      (
        await invoke<{ owner?: string }>('cleanup_account', {
          origin: s.origin,
          email: s.email,
        })
      ).owner;
    if (
      !owner ||
      !(await invoke<boolean>('cleanup_has_copy', { owner, vault }))
    )
      return;
    document.querySelector('.copy-notice')?.remove();
    const notice = document.createElement('aside');
    notice.className = 'copy-notice';
    notice.setAttribute('role', 'status');
    const text = document.createElement('span');
    text.textContent = `「${name}」已从云端删除。`;
    const open = document.createElement('button');
    open.textContent = '清理本机副本';
    open.onclick = () => {
      notice.remove();
      openLocalCleanup('account', vault);
    };
    const close = document.createElement('button');
    close.textContent = '关闭';
    close.onclick = () => notice.remove();
    notice.append(text, open, close);
    (
      Array.from(document.querySelectorAll('dialog[open]')).at(-1) ||
      document.body
    ).append(notice);
  } catch {
    /* A successful cloud deletion is independent of the local scan. */
  }
}
function Cleanup({
  request,
  os,
  installer,
  close,
}: {
  request: Request;
  os: string;
  installer: boolean;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const binding = useRef(session()).current;
  const [preview, setPreview] = useState<Preview>();
  const [owner, setOwner] = useState<string>();
  const [cloud, setCloud] = useState<CloudCopies>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [wipe, setWipe] = useState(request.mode === 'device' || installer);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const single = request.mode === 'account',
    uninstall = request.mode === 'uninstall';
  const title = single
    ? '清理本机副本'
    : uninstall
      ? '卸载 WeNote'
      : '清除本机所有个人数据';
  const chosen = preview?.copies.filter((c) => selected.includes(c.key)) || [];
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    let live = true;
    setPreview(undefined);
    setConfirm(false);
    setError('');
    (async () => {
      await binding?.drain();
      if (single && !binding) throw Error('请登录需要清理的账号');
      const id = single
        ? await identity(binding!)
        : { owner: undefined, cloud: null };
      const result = await invoke<Preview>('cleanup_preview', {
        owner: id.owner,
      });
      if (!live) return;
      setOwner(id.owner);
      setCloud(id.cloud);
      setPreview(result);
      setSelected(
        single
          ? defaultSelection(result.copies, id.cloud).filter(
              (k) =>
                !request.vault ||
                result.copies.some(
                  (c) => c.key === k && c.vault === request.vault,
                ),
            )
          : result.copies
              .filter((c) => !c.external && !c.paused && !c.problem)
              .map((c) => c.key),
      );
    })().catch((e) => {
      if (live) setError(String(e));
    });
    return () => {
      live = false;
    };
  }, [reload, request, binding, single]);
  const cancel = () => {
    if (busy) return;
    if (confirm) {
      setConfirm(false);
      return;
    }
    if (installer)
      void invoke('cleanup_finish_uninstall', { confirmed: false });
    else close();
  };
  async function work(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setMsg('');
    try {
      await fn();
    } catch (e) {
      setError(String(e));
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  }
  async function apply() {
    if (!preview && (single || wipe)) return;
    if (single) {
      const { removed, errors } = await invoke<{
        removed: string[];
        errors: string[];
      }>('cleanup_remove', {
        owner,
        items: chosen.map(({ key, stamp }) => ({ key, stamp })),
      });
      await binding!.changed(
        chosen.filter((c) => removed.includes(c.key)).map((c) => c.vault),
      );
      setPreview(undefined);
      setConfirm(false);
      setReload((v) => v + 1);
      setMsg([`已清理 ${removed.length} 个本机副本`, ...errors].join('\n'));
    } else {
      if (wipe) {
        await invoke('cleanup_reset', {
          stamp: preview!.stamp,
          external: chosen.filter((c) => c.external).map((c) => c.key),
        });
        await clearWebData();
      }
      if (uninstall) {
        await invoke('cleanup_finish_uninstall', { confirmed: true });
      } else {
        location.reload();
      }
    }
  }
  const disabled =
    busy || ((single || wipe) && !preview) || (single && !chosen.length);
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      className="local-cleanup"
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
    >
      <header>
        <h2>{title}</h2>
        <Button disabled={busy} onClick={cancel}>
          {confirm ? '返回' : '关闭'}
        </Button>
      </header>
      {confirm ? (
        <>
          <p>
            {single
              ? `确定删除以下 ${chosen.length} 个本机副本（${size(chosen.reduce((n, c) => n + c.bytes, 0))}）？`
              : wipe
                ? '确定清除这台设备上的 WeNote 个人数据？'
                : '保留本机数据并卸载 WeNote？'}
          </p>
          {(single || wipe) && (
            <>
              <ul>
                {chosen.map((c) => (
                  <li key={c.key}>
                    {c.name}
                    {c.risks.length > 0 ? ' · 有仅在本机的数据' : ''}
                  </li>
                ))}
              </ul>
              <p>云端和其他设备上的笔记不受影响。已清除的本机数据无法撤销。</p>
            </>
          )}
        </>
      ) : (
        <>
          {uninstall && !installer && (
            <Checkbox
              checked={wipe}
              onChange={(e) => setWipe(e.target.checked)}
            >
              同时清除本机所有个人数据
            </Checkbox>
          )}
          {single ? (
            <p>选中的库会在这台设备上暂停同步，以后可以重新下载。</p>
          ) : (
            wipe && (
              <>
                <p>
                  将清除本机各账号的登录信息、草稿、设置、缓存和应用内副本。自选同步目录可逐库勾选，手动导出的文件会保留。
                </p>
                {!!preview?.accounts.length && (
                  <p>本机账号 · {preview.accounts.join('、')}</p>
                )}
              </>
            )
          )}
          {!preview && !error && <p role="status">正在检查本机数据…</p>}
          {(single || wipe) && preview && (
            <>
              {!preview.copies.length && <p>没有找到已登记的本机副本。</p>}
              <ul className="copy-list">
                {preview.copies.map((c) => (
                  <li key={c.key}>
                    <Checkbox
                      checked={selected.includes(c.key)}
                      disabled={
                        busy ||
                        !!c.problem ||
                        c.paused ||
                        (!single && !c.external)
                      }
                      onChange={(e) =>
                        setSelected((keys) =>
                          e.target.checked
                            ? [...keys, c.key]
                            : keys.filter((k) => k !== c.key),
                        )
                      }
                    >
                      {c.name}
                    </Checkbox>
                    <small>
                      {single ? cloudStatus(c.vault, cloud) : c.account} ·{' '}
                      {c.paused ? '本机已移除' : size(c.bytes)}
                    </small>
                    {c.external && <small>{c.path}</small>}
                    {c.problem && <span>{c.problem}</span>}
                    {!!c.risks.length && (
                      <details>
                        <summary>{c.risks.length} 项本机变更或保留文件</summary>
                        <ul>
                          {c.risks.map((r) => (
                            <li key={r}>{r}</li>
                          ))}
                        </ul>
                      </details>
                    )}
                    {!c.paused &&
                      !c.problem &&
                      (single ||
                        (!!binding?.owner && binding.owner === c.owner)) && (
                        <Button
                          size="small"
                          disabled={busy}
                          onClick={() =>
                            void work(async () => {
                              const out = await invoke<string | null>(
                                'cleanup_export',
                                {
                                  owner: owner || binding?.owner,
                                  item: { key: c.key, stamp: c.stamp },
                                  readingGrants: readingHeader(),
                                },
                              );
                              if (out) setMsg(out);
                            })
                          }
                        >
                          先导出
                        </Button>
                      )}
                    {single &&
                      c.paused &&
                      cloudStatus(c.vault, cloud) === '云端可用' && (
                        <Button
                          disabled={busy}
                          onClick={() =>
                            void work(async () => {
                              const folder = await invoke<string>(
                                'cleanup_resume',
                                { owner, key: c.key },
                              );
                              await binding!.changed([], c.vault, folder);
                              setReload((n) => n + 1);
                              setMsg('已恢复此库的本机同步');
                            })
                          }
                        >
                          重新下载
                        </Button>
                      )}
                  </li>
                ))}
              </ul>
            </>
          )}
          {uninstall && os === 'macos' && <p>WeNote 将移到废纸篓。</p>}
        </>
      )}
      {error && (
        <p role="alert">
          {error}{' '}
          <Button
            size="small"
            disabled={busy}
            onClick={() => setReload((n) => n + 1)}
          >
            重新检查
          </Button>
        </p>
      )}
      {msg && <p role="status">{msg}</p>}
      <footer>
        <Button disabled={busy} onClick={cancel}>
          {confirm ? '返回检查' : '取消'}
        </Button>
        <Button
          danger={single || wipe}
          type="primary"
          loading={busy}
          disabled={disabled}
          onClick={() => (confirm ? void work(apply) : setConfirm(true))}
        >
          {confirm
            ? single
              ? '确认删除本机副本'
              : uninstall
                ? '确认卸载'
                : '确认清除本机数据'
            : single
              ? '删除本机副本'
              : uninstall
                ? '卸载 WeNote'
                : '清除本机数据'}
        </Button>
      </footer>
    </dialog>
  );
}
async function clearWebData() {
  localStorage.clear();
  sessionStorage.clear();
  for (const name of [
    'wenote-note-drafts',
    'wenote-model-credentials',
    'wenote-assistant',
    'wenote-client-mcp',
  ]) {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(name);
      let absent = false;
      request.onupgradeneeded = (e) => {
        if (e.oldVersion === 0) {
          absent = true;
          request.transaction?.abort();
        }
      };
      request.onerror = () => (absent ? resolve() : reject(request.error));
      request.onsuccess = () => {
        const db = request.result,
          stores = Array.from(db.objectStoreNames);
        if (!stores.length) {
          db.close();
          resolve();
          return;
        }
        const tx = db.transaction(stores, 'readwrite');
        for (const store of stores) tx.objectStore(store).clear();
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onabort = () => {
          db.close();
          reject(tx.error);
        };
      };
    });
  }
}
export async function mountLocalCleanup() {
  const host = document.getElementById('local-cleanup')!;
  const root = createRoot(host);
  const platform = (await invoke<{ os: string; uninstall: boolean }>(
    'cleanup_platform',
  ).catch(() => null)) || { os: '', uninstall: false };
  const request = (event: Event) => {
    if (
      !window.dispatchEvent(
        new Event('wenote-before-cleanup', { cancelable: true }),
      )
    )
      return;
    const detail = (event as CustomEvent<Request>).detail;
    root.render(
      <WorkspaceTheme>
        <Cleanup
          key={detail.mode}
          request={detail}
          os={platform.os}
          installer={platform.uninstall}
          close={() => root.render(null)}
        />
      </WorkspaceTheme>,
    );
  };
  window.addEventListener('wenote-cleanup', request);
  document.getElementById('local-data')!.onclick = () =>
    openLocalCleanup(session() ? 'account' : 'device');
  document.getElementById('clear-device')!.onclick = () =>
    openLocalCleanup('device');
  const uninstall = document.getElementById('uninstall-client')!;
  uninstall.hidden = platform.os !== 'macos';
  uninstall.onclick = () => openLocalCleanup('uninstall');
  document.documentElement.dataset.cleanupOs = platform.os;
  if (platform.uninstall) {
    openLocalCleanup('uninstall');
    return true;
  }
  return false;
}
