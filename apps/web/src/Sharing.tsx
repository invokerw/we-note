import { Button, type ButtonProps } from "antd";
import {
  BranchesOutlined, CloseOutlined, DownloadOutlined, FileTextOutlined, FileZipOutlined,
  FolderOpenOutlined, FullscreenExitOutlined, FullscreenOutlined, SaveOutlined,
} from "@ant-design/icons";
import { askAction } from "./actionDialog";
import Choice from "./Choice";
import { download } from "./Resources";
import { ShareSaveDialog } from "./ShareSaveDialog";
import { MarkdownView } from "./markdown/Markdown";
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { request, type Vault } from "./api";
import type { ShareClient, ShareLink } from "./NoteShare";
import { isMindMap } from "./plugins/mindFile";
import { WorkspaceTheme } from "./WorkspaceShell";

const MindCanvas = lazy(() => import("./plugins/MindCanvas"));

type Asset = {
  canonical_url: string;
  reference_urls?: string[];
  asset_id: string;
  name: string;
  media_type: string;
  status: string;
};
function useAction() {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function run(f: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await f();
    } catch (e) {
      setMessage(String(e));
    } finally {
      setBusy(false);
    }
  }
  return { message, setMessage, busy, run };
}
export function Sharing({ client, vaults }: { client: ShareClient; vaults: Vault[] }) {
  const [links, setLinks] = useState<ShareLink[]>([]);
  const { message, busy, run } = useAction();
  useEffect(() => {
    let open = true;
    void run(async () => {
      const active = await client.list();
      if (open) setLinks(active);
    });
    return () => { open = false; };
  }, [client]);

  useEffect(() => {
    const next = links.reduce((first, link) => link.expires ? Math.min(first, link.expires) : first, Infinity);
    if (!Number.isFinite(next)) return;
    // Older clients could set arbitrary expiry dates beyond the browser timer limit.
    const delay = Math.min(next * 1000 - Date.now(), 2_147_483_647);
    const timer = window.setTimeout(() => {
      const now = Date.now();
      setLinks(current => current.filter(link => !link.expires || link.expires * 1000 > now));
    }, Math.max(0, delay));
    return () => clearTimeout(timer);
  }, [links]);

  async function stop(link: ShareLink) {
    if (!(await askAction(`停止分享「${link.title}」？已保存的副本可继续使用。`, "停止分享"))) return;
    await client.revoke(link.id);
    setLinks(current => current.filter(item => item.id !== link.id));
  }
  const groups = new Map<string, ShareLink[]>();
  for (const link of links) {
    const group = groups.get(link.vault_id);
    if (group) group.push(link);
    else groups.set(link.vault_id, [link]);
  }
  return (
    <article className="security-panel share-list">
      {message && <p role="status">{message}</p>}
      {!busy && !message && !links.length && <p>暂无有效分享</p>}
      {Array.from(groups, ([vault, items]) => (
        <section key={vault}>
          <h3>{vaults.find(item => item.id === vault)?.name ?? vault}</h3>
          <ul>{items.map(link => (
            <li key={link.id}>
              <div>
                <strong>{link.title}</strong>
                <p>{link.expires ? `${new Date(link.expires * 1000).toLocaleString()} 到期` : "永久有效"}</p>
                {link.password_required && <small>有密码</small>}
              </div>
              <button disabled={busy} onClick={() => run(() => stop(link))}>停止分享</button>
            </li>
          ))}</ul>
        </section>
      ))}
    </article>
  );
}

type EventRow = {
  id: number;
  action: string;
  object_id: string;
  created_at: string;
};
export function Audit({ token }: { token: string }) {
  const [rows, setRows] = useState<EventRow[]>([]),
    [more, setMore] = useState(false);
  const { message, busy, run } = useAction();
  async function load(before = 0) {
    const data: EventRow[] = await (
      await request(
        token,
        "/api/v1/audit" + (before ? "?before=" + before : ""),
      )
    ).json();
    setMore(data.length === 100);
    setRows((prev) => (before ? [...prev, ...data] : data));
  }
  useEffect(() => {
    void run(() => load());
  }, [token]);
  return (
    <article className="security-panel">
      <h1>账户审计日志</h1>
      <table>
        <thead>
          <tr>
            <th>时间</th>
            <th>操作</th>
            <th>对象</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.id}>
              <td>{new Date(e.created_at).toLocaleString()}</td>
              <td>{e.action}</td>
              <td>{e.object_id}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {more && (
        <button
          disabled={busy}
          onClick={() => run(() => load(rows.at(-1)!.id))}
        >
          更早记录
        </button>
      )}
      <p role="status">{message}</p>
    </article>
  );
}

export function readShareLocation() {
  const hash = location.hash.match(
    /^#share=(link_[0-9a-f]{32})\.([A-Za-z0-9_-]{43})$/,
  );
  if (hash) {
    history.replaceState(null, "", "/?share=" + hash[1]);
    return { id: hash[1], secret: hash[2] };
  }
  const id = new URLSearchParams(location.search).get("share");
  return id && /^link_[0-9a-f]{32}$/.test(id) ? { id, secret: "" } : null;
}
type Manifest = {
  files: { path: string; version_id: string }[];
  assets: Asset[];
  allow_import: boolean;
  allow_download: boolean;
};

function useShareFullscreen() {
  const reader = useRef<HTMLElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  function sync() {
    setFullscreen(document.fullscreenElement === reader.current);
  }
  function exit() {
    if (document.fullscreenElement === reader.current) void document.exitFullscreen().catch(sync);
    else setFullscreen(false);
  }
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector("dialog[open]")) exit();
    };
    document.addEventListener("fullscreenchange", sync);
    window.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      window.removeEventListener("keydown", escape);
    };
  }, []);
  async function toggleFullscreen() {
    if (fullscreen) return exit();
    try {
      await reader.current!.requestFullscreen();
    } catch {
      // Some mobile browsers and embedded pages only support in-page fullscreen.
      setFullscreen(true);
    }
  }
  return { reader, fullscreen, toggleFullscreen };
}

function ShareCommand({ label, ...props }: ButtonProps & { label: string }) {
  return (
    <Button type="text" {...props} aria-label={label} title={label}>
      <span className="share-label">{label}</span>
    </Button>
  );
}

export function PublicShare({
  entry,
  token,
  login,
}: {
  entry: { id: string; secret: string };
  token: string;
  login: ReactNode;
}) {
  const [snap, setSnap] = useState<Manifest>();
  const [selected, setSelected] = useState("");
  const [preview, setPreview] = useState<{ version: string; text: string }>();
  const [locked, setLocked] = useState(false);
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedURL, setSavedURL] = useState("");
  const { message, setMessage, busy, run } = useAction();
  const path = "/s/" + entry.id + "/";
  const file =
    snap?.files.find((f) => f.version_id === selected) || snap?.files[0];
  const version = file?.version_id;
  const canPreview = file && !/\.xmind$/i.test(file.path);

  function report(error: unknown) {
    const code = (error as { code?: string }).code;
    if (code === "NOT_FOUND" || code === "SHARE_SESSION_REQUIRED") {
      setSnap(undefined);
      setMessage(
        code === "NOT_FOUND"
          ? "分享链接已失效"
          : "请使用发送者提供的完整链接打开分享。",
      );
    } else setMessage(String(error));
  }
  async function refresh() {
    setSnap(await (await request("", path + "snapshot")).json());
  }
  async function unlock(pass: string) {
    if (entry.secret) {
      try {
        await request("", path + "session", "POST", {
          token: entry.secret,
          password: pass,
        });
      } catch (error) {
        if ((error as { code?: string }).code === "PASSWORD_REQUIRED") {
          setLocked(true);
          if (pass) setMessage("请输入正确的分享密码");
          return;
        }
        throw error;
      }
    }
    setLocked(false);
    setPassword("");
    await refresh();
  }
  useEffect(() => {
    void run(() => unlock("").catch(report));
  }, [entry.id, entry.secret]);
  useEffect(() => {
    if (!snap) return;
    const check = () => {
      if (!document.hidden) refresh().catch(report);
    };
    const timer = setInterval(check, 15000);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [!!snap]);
  useEffect(() => {
    if (!version || !canPreview) return;
    let live = true;
    request("", path + "files/" + version)
      .then((r) => r.json())
      .then((data) => {
        if (live) setPreview({ version, text: data.text });
      })
      .catch((error) => {
        if (live) report(error);
      });
    return () => {
      live = false;
    };
  }, [version, canPreview, path]);
  const { reader, fullscreen, toggleFullscreen } = useShareFullscreen();
  const name = file?.path.split("/").at(-1) || "分享笔记";
  const mind = !!file && isMindMap(file.path);
  const fullscreenLabel = fullscreen ? "退出全屏" : "全屏";
  const content = useRef<HTMLElement>(null);
  useEffect(() => {
    // The document itself no longer scrolls. Let Page Up/Down reach the reading pane.
    const active = document.activeElement;
    if (!mind && (active === document.body || active === reader.current || active?.classList.contains("share-fullscreen")))
      content.current?.focus({ preventScroll: true });
  }, [version, mind, fullscreen]);
  return (
    <WorkspaceTheme>
      <main ref={reader} className="public-share" data-fullscreen={fullscreen || undefined}>
        <header className="share-topbar">
          <div className="share-title">
            {mind ? <BranchesOutlined aria-hidden /> : <FileTextOutlined aria-hidden />}
            {snap && snap.files.length > 1 ? (
              <Choice aria-label="分享中的文件" value={version}
                options={snap.files.map(f => ({ value: f.version_id, label: f.path }))}
                onChange={setSelected} />
            ) : (
              <h1 title={file?.path}>{name}</h1>
            )}
          </div>
          {snap && (
            <div className="share-commands">
              {savedURL ? (
                <ShareCommand href={savedURL} type="primary" label="打开已保存的笔记" icon={<FolderOpenOutlined />} />
              ) : snap.allow_import && (
                <ShareCommand type="primary" label="保存到我的笔记" icon={<SaveOutlined />} onClick={() => setSaving(true)} />
              )}
              {snap.allow_download && file && (
                <ShareCommand label="下载源文件" icon={<DownloadOutlined />} loading={busy}
                  onClick={() => run(() => download(
                    "", path + "files/" + file.version_id + "/download", name, "POST",
                  ).catch(report))} />
              )}
              {snap.allow_download && snap.files.length !== 1 && (
                <form method="post" action={path + "download"}>
                  <ShareCommand htmlType="submit" label="下载快照 ZIP" icon={<FileZipOutlined />} />
                </form>
              )}
            </div>
          )}
          {(canPreview || fullscreen) && (
            <Button className="share-fullscreen" type={fullscreen ? "default" : "text"}
              title={fullscreenLabel} aria-label={fullscreenLabel} onClick={toggleFullscreen}
              icon={fullscreen ? <FullscreenExitOutlined /> : <FullscreenOutlined />} />
          )}
        </header>
        {!snap && (
          <section className="security-panel share-gate">
            {locked && (
              <form onSubmit={(e) => {
                e.preventDefault();
                void run(() => unlock(password).catch(report));
              }}>
                <label>
                  分享密码
                  <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
                </label>
                <Button type="primary" htmlType="submit" loading={busy}>打开分享</Button>
              </form>
            )}
            <p role="status">{message || (busy ? "正在打开分享…" : "")}</p>
          </section>
        )}
        {snap && (
          <>
            {message && (
              <div className="share-notice" role="status">
                <span>{message}</span>
                <Button type="text" size="small" icon={<CloseOutlined />} aria-label="关闭提示" onClick={() => setMessage("")} />
              </div>
            )}
            <section key={version} ref={content} className="share-content document-mode" aria-label="分享正文"
              tabIndex={mind ? undefined : -1} data-markdown-theme={mind ? undefined : "clean"}>
              <div className={mind ? "share-map" : "share-article"}>
                {file && !canPreview && <p>此格式暂不支持在线预览。</p>}
                <SharePreview snap={snap} path={path} file={file} text={preview?.version === version ? preview?.text : undefined} />
              </div>
            </section>
            {saving && snap.allow_import && (
              <ShareSaveDialog
                token={token}
                login={login}
                importPath={path + "import"}
                close={() => setSaving(false)}
                saved={(vault, files, folder) => {
                  if (files[0])
                    setSavedURL(
                      "/?" +
                        new URLSearchParams({ vault, note: files[0].file_id }),
                    );
                  setSaving(false);
                  const previous =
                    snap.files.length === 1 &&
                    files[0] &&
                    files[0].path !== [folder, name].filter(Boolean).join("/");
                  setMessage(
                    previous
                      ? `此笔记已保存过，首次保存位置为 ${files[0].path}`
                      : "已保存到我的笔记",
                  );
                }}
              />
            )}
          </>
        )}
      </main>
    </WorkspaceTheme>
  );
}

function SharePreview({ snap, path, file, text }: {
  snap: Manifest;
  path: string;
  file?: Manifest["files"][number];
  text?: string;
}) {
  const attachments = useRef<HTMLDetailsElement>(null);
  const assetFor = (url: string) =>
    snap.assets.find(
      (a) => a.canonical_url === url || a.reference_urls?.includes(url),
    );
  return (
    <>
      {file && text !== undefined &&
        (isMindMap(file.path) ? (
          <Suspense fallback="正在载入导图…">
            <MindCanvas source={text} shared />
          </Suspense>
        ) : /\.md$/i.test(file.path) ? (
          <MarkdownView
            text={text}
            io={{
              image: (url, alt) => {
                const asset = assetFor(url);
                return asset ? (
                  <img src={path + "assets/" + asset.asset_id} alt={alt} />
                ) : (
                  <span>{alt}</span>
                );
              },
              link: (href) => {
                const asset = assetFor(href);
                if (asset) {
                  if (attachments.current) attachments.current.open = true;
                  document.getElementById(asset.asset_id)?.scrollIntoView();
                  return true;
                }
                return !/^https?:\/\//.test(href);
              },
            }}
          />
        ) : (
          <pre>{text}</pre>
        ))}
      {snap.assets.length > 0 && (
        <details ref={attachments}>
          <summary>随笔记分享的文件（{snap.assets.length}）</summary>
          {snap.assets.map((a) => (
            <figure key={a.asset_id} id={a.asset_id}>
              <figcaption>{a.name}</figcaption>
              {[
                "image/png",
                "image/jpeg",
                "image/gif",
                "image/webp",
              ].includes(a.media_type) && (
                <img
                  loading="lazy"
                  src={path + "assets/" + a.asset_id}
                  alt={a.name}
                />
              )}
            </figure>
          ))}
          {snap.allow_download && snap.files.length === 1 && (
            <form method="post" action={path + "download"}>
              <Button htmlType="submit" icon={<FileZipOutlined />}>下载快照 ZIP</Button>
            </form>
          )}
        </details>
      )}
    </>
  );
}
