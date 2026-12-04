import { Button, Input, type InputRef } from "antd";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { askAction } from "./actionDialog";
import { base64, request } from "./api";
import Choice from "./Choice";
import { containsEntry, entryName, type EntryIO } from "./libraryEntries";
import type { Reading } from "./ReadingPassword";

export type ShareLink = {
  vault_id: string;
  id: string;
  title: string;
  expires: number;
  password_required: boolean;
};
export type ShareClient = {
  origin: string;
  create: (input: { path: string; hash: string; days: number; token_hash: string; key: string }) => Promise<{ id: string }>;
  list: () => Promise<ShareLink[]>;
  revoke: (id: string) => Promise<void>;
};
export function webShareClient(token: string, vault: string): ShareClient {
  const endpoint = "/api/v1/share-links";
  return {
    origin: location.origin,
    create: async ({ path, days, token_hash, key }) => (await request(token, endpoint, "POST", {
      vault_id: vault, paths: [path], duration_days: days, token_hash,
      allow_import: true, allow_download: true,
    }, { "Idempotency-Key": key })).json(),
    list: async () => (await request(token, endpoint)).json(),
    revoke: async id => { await request(token, `${endpoint}/${id}`, "DELETE"); },
  };
}

// A retry of the same snapshot must recover the original URL even if the response was lost.
function prepareLink(client: ShareClient, path: string, revision: string, days: number) {
  const key = crypto.randomUUID();
  const secret = base64(crypto.getRandomValues(new Uint8Array(32)))
    .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  async function publish() {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
    const token_hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
    const link = await client.create({ path, hash: revision, days, token_hash, key });
    return new URL(`/#share=${link.id}.${secret}`, client.origin).href;
  }
  return { revision, days, publish };
}

export function useNoteShare(client: ShareClient | undefined, io: EntryIO, reading: Reading, notify: (msg: string) => void) {
  const [target, setTarget] = useState<{ client: ShareClient; path: string; id?: string; editorRevision?: string }>();
  function open(path: string, editorRevision?: string) {
    if (client) setTarget({ client, path, id: io.identities?.[path], editorRevision });
  }
  const path = target?.path ?? "";
  const revision = io.revisions[path] || target?.editorRevision;
  const available = !!target && target.client === client && target.id === io.identities?.[path]
    && !!revision && reading.ready && !reading.blocker(path);
  useEffect(() => {
    if (target && !available) setTarget(undefined);
  }, [target, available]);
  const draft = io.draft();
  return {
    open,
    dialog: available && <NoteShareDialog key={path} client={target.client} path={path} revision={revision}
      draft={draft?.path === path ? draft : undefined} protectedNote={reading.rules.some(rule => containsEntry(rule.path, path))}
      close={() => setTarget(undefined)} notify={notify} />,
  };
}
function NoteShareDialog({ client, path, revision, draft, protectedNote, close, notify }: {
  client: ShareClient;
  path: string;
  revision: string;
  draft: ReturnType<EntryIO["draft"]>;
  protectedNote: boolean;
  close: () => void;
  notify: (msg: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<InputRef>(null);
  const pending = useRef<ReturnType<typeof prepareLink> | null>(null);
  const title = useId();
  const [days, setDays] = useState(7), [url, setURL] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  async function publish(saveFirst: boolean) {
    setBusy(true);
    setError("");
    try {
      if (protectedNote && !await askAction("持链接者将可以阅读这个版本的独立快照。", "发布分享"))
        return;
      const version = saveFirst && draft?.save ? await draft.save() : revision;
      if (!dialog.current?.open) return;
      if (pending.current?.revision !== version || pending.current.days !== days)
        pending.current = prepareLink(client, path, version, days);
      setURL(await pending.current.publish());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      close();
      notify("分享链接已复制");
    } catch {
      field.current?.focus();
      field.current?.select();
      setError("请选择并复制链接");
    }
  }
  return <dialog ref={dialog} className="note-share-dialog" aria-labelledby={title}
    onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <h2 id={title}>分享 {entryName(path)}</h2>
    {url ? <>
      <p>{days ? `有效期为 ${days} 天` : "永久有效"}。持链接者可查看、保存或下载这个版本。</p>
      <Input ref={field} aria-label="分享链接" readOnly value={url} onFocus={e => e.target.select()} />
      <div className="share-actions">
        <Button type="primary" onClick={copy}>复制链接</Button>
        <Button aria-label="关闭链接" onClick={close}>关闭</Button>
      </div>
    </> : <>
      <label className="share-duration">分享有效期
        <Choice aria-label="分享有效期" value={days} disabled={busy}
          options={[1, 3, 7, 0].map(value => ({ value, label: value ? `${value} 天` : "永久" }))}
          onChange={setDays} />
      </label>
      <p>{draft ? "有尚未保存的修改。" : "持链接者可查看、保存或下载当前版本。"}</p>
      <div className="share-actions">
        <Button type="primary" disabled={busy} onClick={() => publish(false)}>{draft ? "分享已保存版本" : "生成链接"}</Button>
        {draft?.save && <Button disabled={busy} onClick={() => publish(true)}>先保存再分享</Button>}
        <Button disabled={busy} onClick={close}>{draft && !draft.save ? "返回编辑器保存" : "取消"}</Button>
      </div>
    </>}
    {error && <p role="alert">{error}</p>}
  </dialog>;
}
