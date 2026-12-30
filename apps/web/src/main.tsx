import { UploadOutlined } from "@ant-design/icons";
import { QuickSearch } from "./QuickSearchDialog";
import type { QuickFile } from "./quickSearch";
import { TagLibrary, type TagSource } from "./TagLibrary";
import { ensureJournalFile } from "./journal/files";
import { isTemplateFile } from "./journal/templates";
import { TemplateDialog, useTemplateCreation } from "./journal/useTemplateCreation";
import { useJournalPreferences } from "./journal/preferences";
import { clearBatchHistory, notifyEntryChange } from "./libraryEntries";
import { useNoteShare, webShareClient } from "./NoteShare";
import { useVaultSwitch } from "./VaultSwitch";
import { ReadingGate, useReadingPassword, type ReadingState } from "./ReadingPassword";
import { askAction } from "./actionDialog";
import { confirmDiscardEdits, useBeforeUnload } from "./unsavedChanges";
import Choice from "./Choice";
import {
  assistantSettingsPath,
  clearCredential,
  type AssistantSettingsStore,
} from "./assistant/credentials";
import { AssistantPanel } from "./assistant/Panel";
import { Button } from "antd";
import { LibraryNameDialog } from "./LibraryNameDialog";
import { EntryDialog, type EntryCommand } from "./EntryDialog";
import { McpSettings, type AccountMcpRequest } from './mcp/AccountConnections';
import { useMcp, webMcpRequest } from './mcp/Connections';
import { webBackend } from './mcp/backend';
import { CreateNoteWindow } from "./CreateNoteWindow";
import { useNoteStars } from "./StarredNotes";
import { lazy, Suspense, useCallback, useMemo } from "react";
import {
  Sharing,
  Audit,
  PublicShare,
  readShareLocation,
} from "./Sharing";
import { useEffect, useRef, useState } from "react";
import { catalogVersion } from "./assistant/clientVersion";
import { createRoot } from "react-dom/client";
import { handlerKey } from "./plugins/registry";
import { NewVaultShortcut, VaultManager } from "./VaultManager";
import PersonalSettings, { SettingsButton, useAccountProfile, type ProfileRequest } from "./PersonalSettings";
import { browserExport, decodeText, utf8 } from "./plugins/archive";
import {
  containsEntry,
  entryName,
  entryPath,
  isFolder,
  parentFolder,
  type EntryIO,
} from "./libraryEntries";
import Editor, { AssetImage } from "./Editor";
import { TrashDocument, TrashList, type TrashEntry, type TrashAction } from "./TrashPane";
import { useMediaQuery } from "@mantine/hooks";
import { PhoneIcon } from "./PhoneUI";
import { AppShell } from "@mantine/core";
import { WorkspaceShell } from "./WorkspaceShell";
import { useWorkspaceMessage } from "./useWorkspaceMessage";
import { LibraryResources } from "./Resources";
import { rememberSession, base64, Note, request, Vault } from "./api";
import { authStyleOptions, Cover, LibraryPanes, usePanes, type AuthStyle } from "./LibraryUI";
import {
  loadLocalPreferences,
  mergeRemotePreferences,
  markdownPreferences,
  saveLocalPreferences,
  updatePluginPreferences,
  type UserPreferences,
} from "./preferences";
import "./style.css";
import "./phone.css";
import "./workspaceNavigation.css";
import "./workspace.css";
const Admin = lazy(() => import("./Admin"));
import { AccountAction, accountAction } from "./AccountAction";
function AuthStyleSwitcher({
  value,
  onChange,
}: {
  value: AuthStyle;
  onChange: (style: AuthStyle) => void;
}) {
  return (
    <div className="auth-style-switcher" aria-label="登录页风格预览">
      <span>风格预览</span>
      <div role="group" aria-label="选择登录页风格">
        {authStyleOptions.map((style) => (
          <button
            key={style.id}
            type="button"
            aria-pressed={style.id === value}
            onClick={() => onChange(style.id)}
          >
            {style.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function loadAuthStyle(): AuthStyle {
  const stored = localStorage.getItem("wenote-auth-style");
  return authStyleOptions.some((style) => style.id === stored)
    ? (stored as AuthStyle)
    : "paper";
}

function Auth({ login, compact = false }: { login: (s: string) => void; compact?: boolean }) {
  const [register, setRegister] = useState(false),
    [mode, setMode] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [authStyle, setAuthStyle] = useState<AuthStyle>(loadAuthStyle);
  useEffect(() => {
    request("", "/api/v1/auth/registration")
      .then((r) => r.json())
      .then((p) => setMode(p.registration_mode))
      .catch((e) => setError(String(e)));
  }, []);
  function chooseAuthStyle(style: AuthStyle) {
    setAuthStyle(style);
    localStorage.setItem("wenote-auth-style", style);
  }
  return (
    <div className={compact ? "share-auth" : `auth auth-style-${authStyle}`}>
      {!compact && <Cover style={authStyle} />}
      <div className="entry-form">
        {!compact && <AuthStyleSwitcher value={authStyle} onChange={chooseAuthStyle} />}
        {compact ? <h3>{register ? "创建账户" : "登录"}</h3> : <h1>{register ? "创建账户" : "打开你的笔记库"}</h1>}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget),
              body = {
                email: data.get("email"),
                password: data.get("password"),
              };
            setBusy(true);
            setError("");
            setNotice("");
            try {
              if (register) {
                const registration = await (
                  await request("", "/api/v1/auth/register", "POST", body)
                ).json();
                if (registration.verification_required) {
                  setRegister(false);
                  if (registration.delivery_status === "sent") setNotice("请查收验证邮件后登录。");
                  else setError("请联系管理员检查 SMTP，再重发验证邮件。");
                  return;
                }
              }
              const s = await (
                await request("", "/api/v1/auth/login", "POST", body)
              ).json();
              rememberSession(s);
              login(s.access_token);
            } catch (err) {
              setError(String(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            邮箱
            <input type="email" name="email" autoComplete="username" required />
          </label>
          <label>
            密码
            <input
              type="password"
              name="password"
              autoComplete={register ? "new-password" : "current-password"}
              minLength={8}
              required
            />
          </label>
          <button disabled={busy} className="primary">
            {register ? "注册并登录" : "登录"}
          </button>
        </form>
        {mode === "invite_only" && (
          <p>本站仅限邀请注册，请通过邀请邮件创建账户。</p>
        )}
        {mode === "closed" && <p>本站已关闭注册。</p>}
        {mode === "open" && (
          <button
            onClick={() => {
              setRegister(!register);
              setNotice("");
              setError("");
            }}
          >
            {register ? "已有账户，登录" : "创建账户"}
          </button>
        )}
        <p>
          <a href="/#forgot">找回密码</a> · <a href="/#resend">重发验证邮件</a>
        </p>
        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}
      </div>
    </div>
  );
}
type TrashItem = {
  id: string;
  kind: "asset" | "file";
  name: string;
  expires_at: number;
  batch?: string;
  folder?: string;
};
function Library({ token, logout }: { token: string; logout: () => void }) {
  const [vaults, setVaults] = useState<Vault[]>([]),
    [vault, setVault] = useState(""),
    [files, setFiles] = useState<Note[]>([]),
    [note, setNote] = useState<Note | null>(null),
    [view, setView] = useState("files"),
    [trashRevision, refreshTrash] = useState(0),
    [trash, setTrash] = useState<{
      files: Note[];
      items: TrashItem[];
      can_manage: boolean;
    }>(),
    [trashSelected, setTrashSelected] = useState(""),
    [trashBusy,setTrashBusy] = useState(false),
    [trashError,setTrashError] = useState(''),
    [settingsOpen, setSettingsOpen] = useState(false),
    [message, msg] = useWorkspaceMessage(),
    [origin, setOrigin] = useState(location.origin),
    [preferences, setPreferences] =
      useState<UserPreferences>(loadLocalPreferences);
  const switching = useVaultSwitch(JSON.stringify([token, vault]));
  const initialLocation = useRef(new URLSearchParams(location.search));
  const [editorRevision, setEditorRevision] = useState(0);
  const originalHandler = useRef("");
  const [settingsSection, setSettingsSection] = useState<string>();
  function openSettings(section?: string) {
    setSettingsSection(section);
    originalHandler.current = note ? handlerKey(note.path) : "";
    setSettingsOpen(true);
  }
  function closeSettings() {
    setSettingsOpen(false);
    if (note && !dirty.current && originalHandler.current !== handlerKey(note.path)) setEditorRevision(n => n + 1);
  }
  const preferenceWrites = useRef(Promise.resolve());
  const markdownRevision = useRef(0);
  const syncFailure = "Markdown 设置已在本机应用，账号设置同步失败";
  const preferencesRef = useRef(preferences);
  preferencesRef.current = preferences;
  const assistantSettings = useMemo<AssistantSettingsStore>(() => ({
    load: async () => (await request(token, assistantSettingsPath)).json(),
    save: async (model, key) => { await request(token, assistantSettingsPath, "PUT", { model, key }); },
    select: async model => { await request(token, assistantSettingsPath, "PATCH", model); },
  }), [token]);
  const [createAnchor, setCreateAnchor] = useState<HTMLElement | null>(null);
  const [nameDialog, setNameDialog] = useState<"vault" | File | null>(null);
  const [fileCommand, setFileCommand] = useState<EntryCommand | null>(null);
  const panes = usePanes();
  const phone = !!useMediaQuery("(max-width: 720px)");
  const profileRequest = useCallback<ProfileRequest>(async (action, body) => {
    const paths = {me:"/api/v1/me",avatar:"/api/v1/me/avatar",saveAvatar:"/api/v1/me/avatar",password:"/api/v1/auth/password/change"};
    const response = await request(token, paths[action], action === "password" ? "POST" : body ? "PUT" : "GET", body);
    return response.status === 204 ? {} : response.json();
  }, [token]);
  const accountMcp = useCallback<AccountMcpRequest>(async (action, body) => {
    const method = {mcpConnections:'GET',createMcpConnection:'POST',updateMcpConnection:'PATCH',revokeMcpConnection:'DELETE'}[action];
    const response = await request(token, '/api/v1/me/mcp-connections', method, body);
    return response.status === 204 ? null : response.json();
  }, [token]);
  const profile = useAccountProfile(profileRequest);
  const discardOnLeave = useRef<string|null>(null);
  const batchSave = useRef<(() => Promise<string>) | undefined>(undefined);
  const dirty = useRef(false),
    picker = useRef<HTMLInputElement>(null);
  const base = `/api/v1/vaults/${vault}`;
  const pluginDraft=useRef<import("./plugins/PluginEditor").PluginDraft|null>(null);
  const saveBeforeProtect = useRef<(() => Promise<void>) | null>(null);
  const reading = useReadingPassword(vault, {
    state:async () => (await request(token,base+"/reading-password")).json(),
    change:async body => (await request(token,base+"/reading-password","POST",body)).json(),
    mail:async () => { await request(token,"/api/v1/me/reading-password/reset-mail","POST"); }, verifyURL:"/#resend",
  }, list, async path => {
    if (!dirty.current || !note || !containsEntry(path,note.path)) return true;
    if (!await askAction("当前编辑有尚未保存的修改。", "保存并继续", false, "返回编辑")) return false;
    if (!saveBeforeProtect.current) throw Error("请先保存当前修改");
    await saveBeforeProtect.current(); return true;
  });
  const folderGate = panes.folder && reading.blocker(panes.folder);
  const fileGate = note && reading.blocker(note.path);
  useEffect(()=>{if(fileGate?.path.endsWith('/') && !folderGate)panes.browse(fileGate.path);},[fileGate?.path,folderGate && folderGate.path]);
  const [hasUnsavedEdits, setHasUnsavedEdits] = useState(false);
  useBeforeUnload(hasUnsavedEdits);
  const credentialOwner = profile.email ? JSON.stringify([location.origin, profile.email]) : "";
  const connection = useMcp({
    accountRequest: webMcpRequest,
    scope: profile.email && vault ? JSON.stringify([location.origin, profile.email, vault]) : '',
    // Vault IDs identify the same server files even while the profile is loading.
    webVault: vault, vault, desktop: false, backend: webBackend(token, vault),
    dirty: p => !!dirty.current && note?.path === p, dirtyPath: hasUnsavedEdits ? note?.path ?? '' : '',
    changed: (path, previous) => { void run(list); if (!dirty.current && (note?.path === path || note?.path === previous)) setEditorRevision(n => n + 1); },
  });
  async function run(f: () => Promise<void>) {
    try {
      await f();
    } catch (e) {
      msg(String(e));
    }
  }
  useEffect(() => { dirty.current = false; setHasUnsavedEdits(false); }, [vault, note?.file_id, note?.path, editorRevision]);
  async function leave() {
    if (!dirty.current) return true;
    if (!(await confirmDiscardEdits())) return false;
    discardEdits();
    return true;
  }
  function discardEdits() {
    pluginDraft.current = null;
    discardOnLeave.current = note?.file_id ?? null;
  }
  const vaultListRevision = useRef(0);
  const fetchVaults = useCallback(async (): Promise<Vault[]> => {
    const revision = ++vaultListRevision.current;
    const items: Vault[] = (await (await request(token, "/api/v1/vaults")).json()).vaults;
    if (revision === vaultListRevision.current) setVaults(items);
    return items;
  }, [token]);
  async function listVaults() {
    const v = await fetchVaults();
    if (!v.length) panes.setPane("list");
    setVault((x) => v.find(item => item.id === x)?.id || v.find(item => item.id === initialLocation.current.get("vault"))?.id || v[0]?.id || "");
  }
  const activeVault=useRef(vault);activeVault.current=vault;
  const listRequest=useRef(0),initialSelection=useRef("");
  const preparedDirectory = useRef<string | null>(null);
  function firstNote(items: Note[]) {
    return items.find(file => entryPath(file.path, file.current_content_hash) === file.path) ?? null;
  }
  async function switchBook(book: Vault) {
    await switching.start(book.name, async ({signal}) => {
      // The current editor keeps its grants until the destination is ready.
      const read = async (resource: string) => (await request(token, `/api/v1/vaults/${book.id}/${resource}`,
        "GET", undefined, {"X-WeNote-Reading":""}, signal)).json();
      const [directory, policy]: [{files: Note[]}, ReadingState] = await Promise.all([read("files"), read("reading-password")]);
      signal.throwIfAborted();
      if (dirty.current) discardEdits();
      ++listRequest.current;
      activeVault.current = book.id;
      initialSelection.current = book.id;
      preparedDirectory.current = book.id;
      initialLocation.current = new URLSearchParams();
      reading.enter(book.id, policy);
      setVault(book.id);
      setFiles(directory.files);
      setNote(firstNote(directory.files));
      setView("files");
      panes.browse(null);
      msg("");
    });
  }
  async function readFiles(): Promise<Note[]> {
    return (await (await request(token, base + "/files")).json()).files;
  }
  async function list() {
    if (!vault) return;
    const revision=++listRequest.current;
    const next = await readFiles();
    if(activeVault.current!==vault || revision!==listRequest.current)return;
    setFiles(next);
    const wanted=initialLocation.current.get("note");
    if(wanted && initialLocation.current.get("vault")===vault){
      const entry=next.find(f=>f.file_id===wanted);
      if(entry){initialLocation.current=new URLSearchParams();panes.browse(entry.path.includes('/')?entry.path.slice(0,entry.path.lastIndexOf('/')+1):null);setNote(entry);panes.setPane('doc');return;}
      const located=await (await request(token,base+'/reading-password?note='+encodeURIComponent(wanted))).json();
      if(activeVault.current!==vault || revision!==listRequest.current)return;
      if(located.locked?.endsWith('/')){panes.browse(located.locked);setNote(null);return;}
    }
    const state=await (await request(token,base+"/reading-password")).json();
    if(activeVault.current!==vault || revision!==listRequest.current)return;
    const first=initialSelection.current!==vault;
    initialSelection.current=vault;
    setNote(n=>n ? next.find(f=>f.file_id===n.file_id) ?? (state.rules.some((r:{path:string;open:boolean})=>!r.open && containsEntry(r.path,n.path)) ? n : null) : first ? firstNote(next) : null);

  }
  useEffect(() => {
    run(listVaults);
    request(token, "/api/v1/config")
      .then((r) => r.json())
      .then((x) => setOrigin(x.public_url))
      .catch(() => {});
    let live = true;
    const revision = markdownRevision.current;
    request(token, "/api/v1/me/plugin-settings")
      .then((r) => r.json())
      .then((remote) => {
        if (!live) return;
        if (revision !== markdownRevision.current) delete remote.plugins?.["com.wenote.md"];
        const next = mergeRemotePreferences(preferencesRef.current, remote);
        preferencesRef.current = next;
        setPreferences(next);
        saveLocalPreferences(next);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [token]);
  function updatePluginSetting(pluginId: string, settings: unknown) {
    const next = updatePluginPreferences(
      preferencesRef.current,
      pluginId,
      settings,
    );
    preferencesRef.current = next;
    setPreferences(next);
    saveLocalPreferences(next);
    const write = () => request(token, "/api/v1/me/plugin-settings/" + encodeURIComponent(pluginId), "PUT", next.plugins[pluginId]);
    if (pluginId === "com.wenote.md") {
      const revision = ++markdownRevision.current;
      preferenceWrites.current = preferenceWrites.current.then(async () => {
        if (revision !== markdownRevision.current) return;
        try { await write(); }
        catch { if (revision === markdownRevision.current) msg(syncFailure); }
      });
    } else void write().catch(e => msg(String(e)));
  }
  useEffect(() => {
    if (preparedDirectory.current === vault) {
      preparedDirectory.current = null;
      return;
    }
    panes.browse(null);
    setFiles([]);
    setNote(null);
    setView("files");
    if (vault) void run(list);
  }, [vault]);
  useEffect(() => {
    if (view !== "trash" || !vault) return;
    let live = true;
    request(token, base + "/trash").then(r => r.json()).then(data => {
      if (live) setTrash(data);
    }).catch(e => { if (live) setTrashError(String(e)); });
    return () => { live = false; };
  }, [token, base, view, trashRevision]);
  async function openTrash() {
    if (!await leave()) return;
    reading.navigate("");
    setNote(null);
    setTrash(undefined);
    setTrashSelected("");
    setTrashError('');
    setView("trash");
    refreshTrash(n => n + 1);
    panes.browse(null);
  }
  const trashEntries = useMemo(() => {
    if (!trash) return undefined;
    const notes = new Map(trash.files.map(file => [file.file_id,file]));
    const rows = new Map<string,TrashEntry>();
    for (const item of trash.items) {
      const file = notes.get(item.id);
      const path = item.folder || (file ? entryPath(file.path,file.current_content_hash) : item.name);
      const key = item.batch ? `folder:${item.batch}` : item.id;
      const kind = item.folder || isFolder(path) ? 'folder' : item.kind;
      const expiry = new Date(item.expires_at * 1000).toLocaleDateString();
      rows.set(key,{key,path,kind,detail:`${path} · ${expiry} 起可自动清理`});
    }
    return Array.from(rows.values()).sort((a,b) => Number(b.kind === 'folder') - Number(a.kind === 'folder'));
  }, [trash]);
  const selectedTrash = trashEntries?.find(item => item.key === trashSelected);
  const trashGate=selectedTrash && reading.trashBlocker(selectedTrash.path,selectedTrash.kind==='file'?selectedTrash.key:undefined);
  const readTrash = useCallback(async (entry: TrashEntry) => new Uint8Array(await
    (await request(token,`${base}/trash/files/${entry.key}/content`)).arrayBuffer()),[token,base]);
  async function changeTrash(operation: 'restore' | 'purge' | 'empty', entry?: TrashEntry) {
    if (trashBusy || !trash || (operation === 'empty' && !trash.can_manage)) return;
    if (operation === 'purge' && entry && !(await askAction(`永久删除「${entryName(entry.path)}」及其内容？`, "永久删除"))) return;
    setTrashError('');
    setTrashBusy(true);
    try {
      const file = entry && trash.files.find(f => f.file_id === entry.key);
      if (operation === 'restore' && file && entry) {
        await request(token,`${base}/files/${file.file_id}/restore`,'POST',{
          base_version_id:file.current_version_id, base_path:file.path,
          path: entry.kind === 'folder' ? file.path : undefined,
        });
      } else {
        const result = await (await request(token,base + '/trash','POST',{
          operation,kind:file ? 'file' : entry?.kind,id:entry?.key.replace(/^folder:/,''),
        })).json();
        if (activeVault.current !== vault) return;
        if (operation === 'empty') setTrash(undefined);
        if (result.retained) setTrashError(`已保留 ${result.retained} 个仍被引用或未解锁的项目。`);
      }
      if (!entry || entry.key === trashSelected) {setTrashSelected('');panes.setPane('list');}
      await list();
    } catch (error) {
      if (operation !== 'empty') throw error;
      if (activeVault.current === vault) setTrashError(error instanceof Error ? error.message : String(error));
    } finally {
      refreshTrash(n => n+1);
      setTrashBusy(false);
    }
  }
  const trashAction: TrashAction = (op,entry) => void run(() => changeTrash(op,entry));
  const batchScope = JSON.stringify([location.origin, profile.email, vault]);
  async function create(path: string, bytes: Uint8Array, browseTarget = false) {
    const r = await (
      await request(token, base + "/files", "POST", {
        path,
        content: base64(bytes),
      })
    ).json();
    await list();
    notifyEntryChange(batchScope);
    const f = await (await request(token, base + "/files/" + r.file_id)).json();
    if (activeVault.current !== vault) return;
    if (browseTarget) {
      reading.navigate(path);
      panes.browse(parentFolder(path));
    }
    setView("files");
    setNote(f);
    panes.setPane("doc");
  }
  async function select(n: Note, confirmed = false) {
    if (view === "files" && note?.file_id === n.file_id) {
      panes.setPane("doc");
      return true;
    }
    if (!confirmed && !await leave()) return false;
    if (panes.folder && !n.path.startsWith(panes.folder) && folderGate) panes.browse(null);
    reading.navigate(n.path);
    setView("files");
    setNote(n);
    panes.setPane("doc");
    msg("");
    return true;
  }
  async function selectQuick(file: QuickFile) {
    const leaving = note?.file_id !== file.id;
    if (leaving && dirty.current && !await confirmDiscardEdits()) return false;
    const [fresh, policy]: [Note, ReadingState] = await Promise.all([
      request(token, base + "/files/" + file.id).then(r => r.json()),
      request(token, base + "/reading-password").then(r => r.json()),
    ]).catch(async error => {
      if (error.status === 404 || error.status === 423) {
        await reading.refresh(true);
        throw Error("笔记已变化，请重新选择");
      }
      throw error;
    });
    const gate = policy.rules.find(rule => !rule.open && containsEntry(rule.path, fresh.path));
    if (vault !== activeVault.current) return false;
    if (fresh.path !== file.path || fresh.current_version_id !== file.version ||
        !!gate !== file.locked || gate && gate.path !== file.path) {
      await reading.refresh(true);
      throw Error("笔记已变化，请重新选择");
    }
    if (leaving && dirty.current) discardEdits();
    return select(fresh, true);
  }
  function open(id: string) {
    const f = files.find((n) => n.file_id === id);
    if (f) select(f);
  }
  const newVault = () => setNameDialog("vault");
  async function createVault(name: string) {
    if (dirty.current && !await confirmDiscardEdits()) return;
    const response = await request(token, "/api/v1/vaults", "POST", { name });
    const vault = await response.json();
    vaultListRevision.current++;
    setVaults(items => [...items.filter(item => item.id !== vault.id), vault]);
    setSettingsOpen(false);
    void switchBook(vault);
  }
  async function renameVault(id: string, name: string): Promise<Vault> {
    const response = await request(token, "/api/v1/vaults/" + encodeURIComponent(id), "PATCH", {name});
    const updated: Vault = await response.json();
    vaultListRevision.current++;
    setVaults(items => items.map(item => item.id === id ? updated : item));
    return updated;
  }
  async function deleteVault(id: string, remaining: Vault[]) {
    await request(token, "/api/v1/vaults/" + encodeURIComponent(id), "DELETE");
    vaultListRevision.current++;
    setVaults(remaining);
    if (id === vault) {
      setSettingsOpen(false);
      const next = remaining[0];
      setVault(next?.id || "");
      panes.setPane(next && phone ? "list" : "doc");
    }
  }
  const tagScope = JSON.stringify([batchScope, reading.ready, reading.rules]);
  const tagSource = useMemo<TagSource>(() => ({
    async quick({ q, required }, signal, preview) {
      const args = new URLSearchParams({ view: "quick", q });
      for (const tag of required) args.append("tag", tag);
      for (const file of preview ?? []) args.append("preview", file.id);
      return (await request(token, base + "/search?" + args, "GET", undefined, {}, signal)).json();
    },
    async list() { return (await request(token, base + "/tags?view=list")).json(); },
    async search(tags, q) {
      const args = new URLSearchParams({ tag_mode: "exact", q });
      for (const tag of tags) args.append("tag", tag);
      return (await request(token, base + "/search?" + args)).json();
    },
  }), [token, base, tagScope, files]);
  const searchContent = useCallback(async (query: string) => {
    if (!vault) return [];
    const hits: {path:string}[] = await (await request(token, base + "/search?" + new URLSearchParams({q:query}))).json();
    return hits.map(hit => hit.path);
  },[base,token,vault,files]);
  const byPath = new Map(files.map((f) => [f.path, f]));
  const stars = useNoteStars(profile.email && vault ? JSON.stringify([profile.email, vault]) : undefined,
    path => byPath.get(path)?.file_id, msg);
  const openPath = (path: string) => {
    const file = byPath.get(path);
    return file ? select(file) : Promise.resolve(false);
  };
  async function browseFolder(target: string) {
    initialLocation.current = new URLSearchParams();
    if (note && reading.rules.some(rule => containsEntry(rule.path, note.path) && !containsEntry(rule.path, target))) {
      if (!await leave()) return false;
      setNote(null);
    }
    reading.navigate(target);
    return true;
  }
  const paths = reading.ready ? reading.paths(files.map((f) => entryPath(f.path, f.current_content_hash))) : [];
  const entries: EntryIO = {
    identities: Object.fromEntries(files.map((f) => [f.path, f.file_id])),
    batchScope,
    draft: () =>
      dirty.current && note
        ? {
            path: note.path,
            save: batchSave.current,
            edit: () => panes.setPane("doc"),
          }
        : undefined,
    prepareBatch: async (op, item, reverse) => (await reading.prepareBatch(op, item, reverse, async () => {
      const fresh = await readFiles();
      return Object.fromEntries(fresh.map(f => [f.path, f.current_version_id]));
    })) ?? item,
    batch: async (operation, items) => {
      const response = await request(token, base + "/entries", "POST", {
        operation,
        items,
      });
      return (await response.json()).results;
    },
    revisions: Object.fromEntries(
      files.map((f) => [f.path, f.current_version_id]),
    ),
    read: async (path) => {
      const f = byPath.get(path);
      if (!f) throw Error("笔记已移动或删除");
      return new Uint8Array(
        await (
          await request(token, base + "/files/" + f.file_id + "/content")
        ).arrayBuffer(),
      );
    },
    write: async (path, bytes) => {
      await request(token, base + "/files", "POST", {
        path,
        content: base64(bytes),
      });
      notifyEntryChange(batchScope);
    },
    change: async (operation, source, destination, expected) => {
      if (
        dirty.current &&
        note &&
        operation !== "copy" &&
        containsEntry(source, note.path)
      )
        throw Error("请先保存正在编辑的笔记");
      const hidden=reading.rules.filter(r=>!r.open && (containsEntry(source,r.path) || containsEntry(r.path,source)));
      const options=await reading.moveOptions(source,destination,operation);
      let unseen:Record<string,string>={};
      if(hidden.length){const fresh:Note[]=(await (await request(token,base+"/files")).json()).files;unseen=Object.fromEntries(fresh.filter(f=>containsEntry(source,f.path) && !(f.path in expected) && hidden.some(r=>containsEntry(r.path,f.path))).map(f=>[f.path,f.current_version_id]));}
      await request(token, base + "/entry", "POST", { ...options,
        operation,
        source,
        destination,
        expected:{...unseen,...expected},
      });
      notifyEntryChange(batchScope);
    },
    refresh: async()=>{await reading.refresh(true);},
    output: browserExport,
    image: (src, alt) => (
      <AssetImage src={src} alt={alt} token={token} origin={origin} />
    ),
    print: () => window.print(),
    openCreated: async (path) => {
      if (dirty.current) return;
      const fresh = await readFiles();
      const target = fresh.find((f) => f.path === path);
      if (target) select(target);
    },
  };
  const journal = useJournalPreferences(profile.email && vault ? batchScope : undefined,
    async patch => (await request(token, base + '/journal-settings', patch ? 'PATCH' : 'GET', patch)).json(), settingsOpen);
  const templateWriter = reading.ready ? {
    authorize: reading.authorizePath, write: entries.write,
    list: async () => {
      const fresh = await readFiles();
      if (activeVault.current !== vault) throw Error('已离开当前笔记库');
      setFiles(fresh);
      return [...fresh.map(f => entryPath(f.path, f.current_content_hash)), ...reading.rules.map(rule => rule.path)];
    },
  } : undefined;
  const templates = useTemplateCreation(batchScope);
  async function openJournal(target: string, period: string) {
    if (!journal.ready || !reading.ready) return false;
    await reading.authorizePath(target);
    async function find() {
      const fresh = await readFiles();
      if (activeVault.current === vault) setFiles(fresh);
      return fresh.find(f => f.path === target);
    }
    const existing = await find();
    if (activeVault.current !== vault) return false;
    const body = existing === undefined ? await templates.journal(target, period) : "";
    if (body === null) return false;
    const same = view === "files" && !!existing && note?.file_id === existing.file_id;
    const discard = !same && dirty.current;
    if (discard && !await confirmDiscardEdits()) return false;
    if (activeVault.current !== vault) return false;
    const file = await ensureJournalFile(existing, () => entries.write(target, utf8.encode(body)), find);
    if (activeVault.current !== vault) return false;
    if (discard) {
      pluginDraft.current = null;
      discardOnLeave.current = note?.file_id ?? null;
    }
    initialLocation.current = new URLSearchParams();
    reading.navigate(file.path);
    panes.browse(parentFolder(file.path));
    setView("files");
    setNote(file);
    panes.setPane("doc");
    return true;
  }
  const shareClient = useMemo(() => webShareClient(token, vault), [token, vault]);
  const sharing = useNoteShare(shareClient, entries, reading, msg);
  return (
    <TagLibrary scope={tagScope} source={vault && reading.ready && view === "files" ? tagSource : undefined} dirty={hasUnsavedEdits} open={panes.viewTag}>
    <WorkspaceShell navigation={{ panes, scope: batchScope, title: vaults.find(v => v.id === vault)?.name || "笔记库",
      readable: paths.filter(p => !p.endsWith('/') && !reading.blocker(p)), open: openPath, browse: browseFolder }} switchFeedback={switching.feedback} className={phone ? "layout android-phone" : "layout"} data-pane={panes.pane} data-columns={panes.columns}>
      <QuickSearch paths={paths} entries={entries} active={note?.path ?? ""}
        stars={stars} reading={reading} name={vaults.find(v=>v.id===vault)?.name ?? "笔记库"}
        disabled={settingsOpen || !!switching.feedback} select={selectQuick}>
      <LibraryPanes
        key={vault}
        share={sharing.open}
        reading={reading}
        phone={phone}
        panes={panes}
        stars={stars}
        paths={paths}
        entries={vault ? entries : undefined}
        journal={vault ? {preferences: journal, open: openJournal} : undefined}
        active={note?.path || ""}
        open={openPath}
        myShares={() => openSettings("我的分享")}
        vault={
          <div className="vault client-vault-row">
            <Choice aria-label="笔记库" value={vault}
              options={vaults.map(v => ({ value: v.id, label: v.name }))}
              onChange={async value => {
                const book = vaults.find(item => item.id === value);
                if (book && book.id !== vault && (!dirty.current || await confirmDiscardEdits())) await switchBook(book);
              }} />
            {view !== "trash" && <NewVaultShortcut onClick={newVault}/>}
          </div>
        }
        create={setCreateAnchor}
        fromTemplate={templates.document}
        avatar={<SettingsButton avatar={profile.avatar} open={() => openSettings()}/>}
        searchContent={searchContent}
        historyKey={vault}
        trash={{active:view === 'trash',disabled:!vault,open:openTrash,list:<TrashList phone={phone}
          entries={trashEntries} error={trashError} selected={trashSelected} action={trashAction} busy={trashBusy} canPurge={!!trash?.can_manage}
          select={entry => {reading.navigate(entry.path);setTrashSelected(entry.key);panes.setPane(entry.kind === 'file' || reading.trashBlocker(entry.path) ? 'doc' : 'list');}}
          empty={{
            confirmation: '确定清空当前笔记库的回收站？永久删除后无法恢复。仍被引用或未解锁的项目将保留。',
            submit: () => run(() => changeTrash('empty')),
          }}/>}}
        allNotes={() => { if (view === 'trash') setView('files'); return true; }}
        listActions={
          <button disabled={!vault} title="上传笔记" aria-label="上传笔记" onClick={() => picker.current?.click()}><UploadOutlined /></button>
        }
      />
      {templates.request && reading.ready && <Suspense fallback={null}><TemplateDialog request={templates.request} preferences={journal} paths={paths}
        close={templates.close} reading={reading}
        read={async path => {
          const file = (await readFiles()).find(f => f.path === path);
          if (!file) throw Error("文件已移动或删除");
          const response = await request(token, `${base}/files/${file.file_id}/content`);
          return decodeText(new Uint8Array(await response.arrayBuffer()));
        }} create={async (path, text) => {
          await reading.authorizePath(path);
          if (activeVault.current !== vault || !await leave() || activeVault.current !== vault) return;
          await create(path, utf8.encode(text), true);
        }} /></Suspense>}
      {reading.dialogs}
      {sharing.dialog}
      {nameDialog && <LibraryNameDialog title={nameDialog === "vault" ? "新建笔记库" : "上传笔记"}
        label={nameDialog === "vault" ? "笔记库名称" : "保存路径"}
        initialValue={nameDialog === "vault" ? "" : nameDialog.name} action={nameDialog === "vault" ? "创建" : "上传"}
        close={() => setNameDialog(null)} save={nameDialog === "vault" ? createVault : async path => {
          if (nameDialog.size > 16 << 20) throw Error("笔记超过 16 MiB");
          if (await leave()) await create(path, new Uint8Array(await nameDialog.arrayBuffer()));
        }} />}
      {fileCommand && <EntryDialog command={fileCommand} paths={paths} io={entries}
        onChange={(_, destination) => panes.browse(destination)} close={() => setFileCommand(null)} />}
      {createAnchor && vault && <CreateNoteWindow anchor={createAnchor} phone={phone} folder={panes.folder || ""}
        fromTemplate={() => templates.document(panes.folder || "")} paths={paths} io={entries} close={() => setCreateAnchor(null)}
        createAtPath={async (path, bytes) => { if (await leave()) await create(path, bytes); }}
        browse={folder => { setView("files"); panes.browse(folder); }} />}
      {settingsOpen && <PersonalSettings initialSection={settingsSection} vaultManager={<VaultManager current={vault} list={fetchVaults} create={newVault} rename={renameVault} remove={deleteVault}/>} journal={vault ? {preferences: journal, paths, writer:templateWriter} : undefined} mcp={<McpSettings key={profile.email} local={connection} request={accountMcp} origin={location.origin}/>} profile={profile} request={profileRequest} phone={phone} close={closeSettings} confirmLeave={leave} logout={() => {clearBatchHistory(location.origin, profile.email); logout();}} preferences={preferences} updatePluginSetting={updatePluginSetting}
        exportPanel={vault ? <LibraryResources authorize={reading.exportWith} vaultName={vaults.find(v => v.id === vault)?.name || vault} base={base} token={token} onImported={list} viewFolder={async folder => { if (!await leave()) return; setNote(null); setView("files"); panes.browse(folder ? folder + "/" : null); closeSettings(); }}/> : <p>请先选择笔记库。</p>}
        audit={<Audit token={token}/>} manage={profile.admin && <a href="/gm" onClick={async e => { if (!dirty.current) return; e.preventDefault(); if (await leave()) location.assign("/gm"); }}>服务端管理</a>}
        shares={<Sharing client={shareClient} vaults={vaults}/>}/>}
      <AppShell.Main className="workspace">
        {phone && (view !== "files" || !note) && (
          <header className="phone-head">
            <button aria-label="返回笔记列表" onClick={() => panes.setPane("list")}><PhoneIcon name="back" /></button>
          </header>
        )}
        <input
          ref={picker}
          hidden
          type="file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) setNameDialog(f);
            e.target.value = "";
          }}
        />
        {message && (
          <div role="status" className="message">
            {message}
            {message === syncFailure && <button onClick={() => {
              msg("");
              updatePluginSetting("com.wenote.md", preferencesRef.current.plugins["com.wenote.md"]);
            }}>重试</button>}
            <button aria-label="关闭提示" onClick={() => msg("")}>
              ×
            </button>
          </div>
        )}
        {vault && !reading.ready ? <p role="status">{reading.error || "正在读取保护状态…"}</p> : view === "files" && folderGate && (!note || fileGate) ? null : view === "files" && fileGate ? <ReadingGate key={fileGate.path} reading={reading} path={fileGate.path} back={phone ? ()=>{reading.navigate(panes.folder || '');panes.setPane('list');} : undefined}/> : view === "files" && note ? (
          <>
            <Editor
              key={JSON.stringify([note.file_id, note.path, editorRevision])}
              {...{
                note,
                templateFile: isTemplateFile(note.path, journal.templateDirectory),
                stars,
                phoneBack: phone ? () => {reading.navigate(panes.folder || "");panes.setPane("list");} : undefined,
                pluginDraft, saveBeforeProtect, openShare: () => sharing.open(note.path),
                toggleFocus: panes.toggleFocus,
                focused: panes.columns === 1,
                actions: (
                  <>
                    {["重命名", "移动到", "复制", "删除"].map(label => (
                      <button key={label} onClick={() => setFileCommand({
                        label, source: note.path, expected: { [note.path]: note.current_version_id },
                      })}>{label === "删除" ? "移入回收站" : label}</button>
                    ))}
                  </>
                ),
                files,
                open,
                token,
                vault,
                origin,
                preferences,
                updatePluginSetting,
                account: profile.email,
                discardOnLeave,
                changed: list,
                batchSave,
                dirty: (b) => {
                  dirty.current = b; setHasUnsavedEdits(b);
                },
                notify: msg,
              }}
            />
          </>
        ) : view === "files" ? (
          <article className="blank-document">
            <h1>{vault ? "笔记库" : "创建你的第一个笔记库"}</h1>
            <p>
              {files.length
                ? "从文件树打开一篇笔记。"
                : vault
                  ? "新建笔记，或上传已有文件。"
                  : "创建笔记库，开始整理笔记。"}
            </p>
            <Button type="primary" aria-haspopup="dialog" onClick={e => vault ? setCreateAnchor(e.currentTarget) : newVault()}>
              {vault ? "写一篇笔记" : "创建笔记库"}
            </Button>
          </article>
        ) : trashGate ? <ReadingGate reading={reading} path={trashGate.path} ruleID={trashGate.id} back={phone?()=>panes.setPane("list"):undefined}/> : selectedTrash?.kind === 'file' ? (
          <TrashDocument key={selectedTrash.key} entry={selectedTrash} read={readTrash} theme={markdownPreferences(preferences).theme} io={{image:entries.image}}
            action={trashAction} busy={trashBusy} canPurge={!!trash?.can_manage}/>
        ) : (
          <article className="trash-blank" aria-label="回收站空白内容区" />
        )}
      </AppShell.Main>
      <AssistantPanel readPage={async (url, signal, accept) => (await request(token, "/api/v1/me/webpage", "POST", {url, accept}, {}, signal)).json()} credentialOwner={credentialOwner} key={"assistant:"+connection.scope} connection={connection} folder={panes.folder??""} path={view==='files' && !reading.rules.some(r=>containsEntry(r.path,note?.path || '')) ? note?.path??'':''} paths={paths.filter(p=>!reading.rules.some(r=>containsEntry(r.path,p)))} openFile={openPath} accountSettings={assistantSettings}/>
      </QuickSearch>
    </WorkspaceShell>
    </TagLibrary>
  );
}
function App() {
  const [action, setAction] = useState(accountAction);
  const [shared, setShared] = useState(readShareLocation);
  useEffect(() => {
    const navigate = () => {
      setAction(accountAction());
      const route = readShareLocation();
      setShared((old) =>
        route && !route.secret && old?.id === route.id ? old : route,
      );
    };
    window.addEventListener("hashchange", navigate);
    window.addEventListener("popstate", navigate);
    return () => {
      window.removeEventListener("hashchange", navigate);
      window.removeEventListener("popstate", navigate);
    };
  }, []);

  const [token, setToken] = useState(
    sessionStorage.getItem("wenote-session") || "",
  );
  const auth = (
    <Auth
      compact={!!shared}
      login={(s) => {
        sessionStorage.setItem("wenote-session", s);
        setToken(s);
      }}
    />
  );
  if (action)
    return (
      <AccountAction
        key={action.name + action.secret}
        action={action}
        token={token}
      />
    );
  if (location.pathname.startsWith("/gm"))
    return (
      <Suspense fallback={<div role="status">正在载入管理后台…</div>}>
        <Admin
          token={token}
          login={setToken}
          logout={() => {
            clearBatchHistory(location.origin);
            clearCredential();
            void request(token, "/api/v1/auth/logout", "POST").catch(() => {});
            sessionStorage.removeItem("wenote-renewal");
            sessionStorage.removeItem("wenote-session");
            setToken("");
          }}
        />
      </Suspense>
    );
  if (shared)
    return (
      <PublicShare key={shared.id} entry={shared} token={token} login={auth} />
    );
  return token ? (
    <Library
      token={token}
      logout={() => {
        clearCredential();
        void request(token, "/api/v1/auth/logout", "POST").catch(() => {});
        sessionStorage.removeItem("wenote-renewal");
        sessionStorage.removeItem("wenote-session");
        setToken("");
      }}
    />
  ) : (
    auth
  );
}
void catalogVersion();
createRoot(document.getElementById("root")!).render(<App />);
