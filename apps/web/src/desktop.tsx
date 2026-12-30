import { ImportOutlined } from "@ant-design/icons";
import { QuickSearch } from "./QuickSearchDialog";
import type { QuickFile } from "./quickSearch";
import { TagLibrary, useLocalTags } from "./TagLibrary";
import { MermaidOutput } from "./markdown/mermaidImage";
import { ensureJournalFile } from "./journal/files";
import { isTemplateFile } from "./journal/templates";
import { TemplateDialog, useTemplateCreation } from "./journal/useTemplateCreation";
import { useJournalPreferences } from "./journal/preferences";
import { FindDocument, NoteFindBar } from "./find/NoteFind";
import { clearBatchHistory, notifyEntryChange } from "./libraryEntries";
import type { BatchResult, Versions } from "./batchEntries";
import { useNoteShare, type ShareClient } from "./NoteShare";
import { Sharing } from "./Sharing";
import { useVaultSwitch, type SwitchAttempt } from "./VaultSwitch";
import { ReadingGate, useReadingPassword, type ReadingState } from "./ReadingPassword";
import { readingGrants, readingHeader } from "./readingSession";
import { readNativePage } from "./assistant/nativePage";
import { askAction } from "./actionDialog";
import { confirmDiscardEdits, useBeforeUnload } from "./unsavedChanges";
import { bindCloseEditor } from "./desktopClose";
import Choice from "./Choice";
import { clearCredential, type AssistantSettingsStore } from "./assistant/credentials";
import { AssistantPanel } from "./assistant/Panel";
import { Button } from "antd";
import { LibraryNameDialog } from "./LibraryNameDialog";
import { NewVaultShortcut, VaultManager, type VaultActions } from "./VaultManager";
import { McpSettings, type AccountMcpRequest } from './mcp/AccountConnections';
import { useMcp } from './mcp/Connections';
import { nativeBackend } from './mcp/backend';
import { DesktopUpdatePanel } from "./DesktopUpdatePanel";
import { bindUpdateEditor, installingDesktopUpdate, useDesktopUpdate, type PrepareEditor } from "./desktopUpdate";
import DeviceSyncSettings, { type SyncSettings } from "./DeviceSyncSettings";
import { SyncConflicts } from "./SyncConflicts";
import { CreateNoteWindow } from "./CreateNoteWindow";
import { StarButton, useNoteStars } from "./StarredNotes";
import { checkPicture } from "./api";
import { PluginEditor } from "./plugins/PluginEditor";
import { decodeText, fromBase64, utf8, type ExportFile } from "./plugins/archive";
import { handler, handlerKey, isMarkdownEditor, openTextDocument, vditorId } from "./plugins/registry";
import AppIconSettings from "./AppIconSettings";
import PersonalSettings, { SettingsButton, useAccountProfile, type ProfileRequest } from "./PersonalSettings";
import { TextFile } from "./markdown/textFile";
import { Suspense, useEffect, useRef, useState, useMemo, useCallback, useEffectEvent, useLayoutEffect, useId } from "react";
import { catalogVersion } from "./assistant/clientVersion";
import { createRoot } from "react-dom/client";
import type { RichWriting } from "./markdown/crepeSource";
import { applyDocumentText, captureInsertion, resumeWriting } from "./markdown/Source";
import type { EditorView } from "@codemirror/view";
import { Document, type Mode } from "./markdown/Markdown";
import { formatMarkdown } from "./markdown/saveFormat";
import { resolvePath, linkTarget } from "./markdown/document";
import { Resources, type ResourceClient, type Hit } from "./Resources";
import { multipart, multipartThreshold } from "./multipart";
import { base64 } from "./api";
import {
  containsEntry,
  entryPath,
  parentFolder,
  type EntryIO,
} from "./libraryEntries";
import { NoteInfoPanel, NoteInfoToggle } from "./NoteInfo";
import { TrashDocument, TrashList, type TrashEntry, type TrashAction } from "./TrashPane";
import { LibraryPanes, NoteHeading, usePanes } from "./LibraryUI";
import { AppShell } from "@mantine/core";
import { WorkspaceShell } from "./WorkspaceShell";
import { useWorkspaceMessage } from "./useWorkspaceMessage";
import { PhoneIcon, useClientPhone, useAndroidBack } from "./PhoneUI";
import {
  loadLocalPreferences,
  noteMode,
  markdownPreferences,
  saveLocalPreferences,
  saveNoteMode,
  updatePluginPreferences,
  type UserPreferences,
} from "./preferences";
import "./style.css";
import "./phone.css";
import "./workspaceNavigation.css";
import "./workspace.css";

window.addEventListener("wenote-account-signout", event => {
  const [origin, account] = (event as CustomEvent<[string, string]>).detail;
  clearBatchHistory(origin, account);
});
function setFileUndo(count: number | null) {
  return window.__TAURI__.core.invoke<void>("set_file_undo", { count });
}
async function timeoutPreference(duration: number, actionable: boolean) {
  const result = await window.__TAURI__.core.invoke<{milliseconds: number}>("mobile_control", {
    action: "feedbackTimeout", payload: {duration, actionable},
  });
  return result.milliseconds;
}

type TrashedFile = { external: boolean; batch: string; path: string };
type Book = {id: string; name: string};

type BookSnapshot = {entries: Record<string, string>; policy: ReadingState};
type BookSwitch = SwitchAttempt & {prepare: () => Promise<BookSnapshot>};

type Binding = {
  initial?: BookSnapshot;
  android?: boolean;
  mobile?: boolean;
  vault: string;
  account?: string;
  origin?: string;
  restoredBinding?: string;
  requiresLogin?: boolean;
  owner?: string;
  books?: Book[];
  refreshBooks?: () => Promise<Book[]>;
  switchBook?: (id: string, closeEditor: () => void, attempt: BookSwitch) => void | Promise<void>;
  vaultManager?: Omit<VaultActions, "remove"> & {remove: (id: string, remaining: Book[], closeEditor: () => void) => Promise<void>};
  syncSettings?: SyncSettings;
  logout?: () => void;
  name?: string;
  synchronize?: () => Promise<boolean | undefined>;
  onSaved?: (vault: string) => void;
  access: () => Promise<string>;
};
declare global {
  interface Window {
    __TAURI__: {
      window?: {
        getCurrentWindow(): {
          onCloseRequested(listener: (event: { preventDefault(): void }) => Promise<void>): Promise<() => void>;
        };
      };
      app?: {
        onBackButtonPress?: (
          listener: () => void,
        ) => Promise<{ unregister: () => Promise<void> }>;
      };
      core: { invoke: <T>(name: string, args: unknown) => Promise<T> };
    };
  }
}
function notebookCommand(owner: string | undefined, origin: string | null, onSaved?: Binding["onSaved"]) {
  return async function local<T>(
    vault: string,
    action: string,
    args: Record<string, unknown> = {},
  ) {
    const result = await window.__TAURI__.core.invoke<T>("notebook", {
      vault,
      owner,
      sessionOrigin: args.token ? origin : null,
      readingGrants: args.background ? "" : (args.readingGrant ?? readingHeader()),
      operation: { action, ...args },
    });
    if (action === "save" || action === "save_bytes") onSaved?.(vault);
    return result;
  };
}
function isAsset(src: string) {
  return src.startsWith("https://wenote-draft.invalid/assets/") || /^https?:\/\/[^/]+\/assets\/(?:asset_[\w-]+|(?:[\w-]+\/[\w-]+\/)?\d{4}\/\d{2}\/\d{2}\/[a-f0-9]{64}|[\w-]+\/[\w-]+\/\d{4}\/\d{2}\/\d{2}\/[a-f0-9]{16})$/.test(src);
}
function LocalImage({
  path,
  binding,
  src,
  alt,
}: {
  path:string;
  binding: Binding;
  src: string;
  alt: string;
}) {
  const origin = binding.origin ?? localStorage.getItem("origin");
  const local = useMemo(() => notebookCommand(binding.owner, origin), [binding.owner, origin]);
  const [url, set] = useState("");
  useEffect(() => {
    let live = true;
    set("");
    if (isAsset(src)) {
      binding
        .access()
        .catch(() => "")
        .then((token) =>
          local<{ type: string; data: string }>(binding.vault, "image", {
            url: src, path,
            token,
          }),
        )
        .then((a) => {
          if (live && a.type.startsWith("image/"))
            set(`data:${a.type};base64,${a.data}`);
        })
        .catch(() => {
          if (live) set("");
        });
    } else if (src.startsWith("https://")) set(src);
    return () => {
      live = false;
    };
  }, [binding, src,path]);
  return url ? (
    <img src={url} alt={alt} referrerPolicy="no-referrer" />
  ) : (
    <span>{alt}</span>
  );
}
function Workspace({
  binding,
  close,
}: {
  binding: Binding;
  close: () => void;
}) {
  const origin = binding.origin ?? localStorage.getItem("origin");
  const local = useMemo(
    () => notebookCommand(binding.owner, origin, binding.onSaved),
    [binding.owner, origin, binding.onSaved],
  );
  const [books, setBooks] = useState(binding.books);
  const switching = useVaultSwitch(binding.vault);
  const [namingBook, setNamingBook] = useState(false);
  const [createdBook, setCreatedBook] = useState<Book>();
  const vaultManager = binding.vaultManager;
  function newBook() {
    setCreatedBook(undefined);
    setNamingBook(true);
  }
  async function createAndOpenBook(name: string) {
    if (!vaultManager || !binding.switchBook || (dirty && !await confirmDiscardEdits())) return;
    const book = createdBook || await vaultManager.create(name);
    setCreatedBook(book);
    try { await openBook(book, true); }
    catch (e) { throw Error(`「${book.name}」已创建，打开失败。${String(e)}`); }
  }
  useEffect(() => {
    function update(event: Event) {
      const detail = (event as CustomEvent<Pick<Binding, "owner" | "books">>).detail;
      if (detail.owner === binding.owner) setBooks(detail.books);
    }
    window.addEventListener("account-vaults-updated", update);
    return () => window.removeEventListener("account-vaults-updated", update);
  }, [binding]);
  async function openBook(book: Book, errorInForm = false) {
    await switching.start(book.name, async attempt => {
      await binding.switchBook?.(book.id, close, {...attempt, prepare: async () => {
        attempt.setSyncing(false);
        attempt.signal.throwIfAborted();
        const policy = await local<ReadingState>(book.id, "reading_state", {token:await session(), readingGrant:""});
        attempt.signal.throwIfAborted();
        // Reading the policy first also updates the native directory filter.
        const entries = await local<Record<string, string>>(book.id, "library", {readingGrant:""});
        attempt.signal.throwIfAborted();
        return {entries, policy};
      }});
    }, errorInForm);
  }
  async function switchBook(id: string) {
    const book = books?.find(item => item.id === id);
    if (book && id !== binding.vault && (!dirty || await confirmDiscardEdits())) await openBook(book);
  }
  const recentKey = binding.owner ? `mac-note:${binding.owner}:${binding.vault}` : undefined;
  const [revisions, list] = useState<Record<string, string>>(binding.initial?.entries ?? {}),
    [path, choose] = useState(""),
    [text, setText] = useState(""),
    [saved, setSaved] = useState(""),
    [base, setBase] = useState<string | null>(null),
    [mode, setMode] = useState<Mode>("read"),
    [message, notify] = useWorkspaceMessage(),
    [busy, setBusy] = useState(false);
  const diskFiles = useMemo(
    () => Object.entries(revisions).map(([p, h]) => entryPath(p, h)),
    [revisions],
  );
  const [createAnchor, setCreateAnchor] = useState<HTMLElement | null>(null);
  const panes = usePanes();
  useEffect(() => {
    if (panes.pane === "doc" || !binding.refreshBooks || !navigator.onLine) return;
    let active = true;
    binding.refreshBooks().then(available => {
      if (!active) return;
      const current = binding.books?.find(book => book.id === binding.vault);
      setBooks(current && !available.some(book => book.id === current.id) ? [current, ...available] : available);
    }).catch(() => { /* The cached list remains usable offline. */ });
    return () => { active = false; };
  }, [binding, panes.pane]);
  const phone = useClientPhone(!!binding.mobile || !!binding.android);
  const desktopUpdate = useDesktopUpdate();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<string>();
  function openSettings(section?: string) {
    originalHandler.current = handlerKey(path);
    setSettingsSection(section);
    setSettingsOpen(true);
  }
  const profileRequest = useCallback<ProfileRequest>(async (action, body) => local(binding.vault, "profile", {token: await binding.access(), operation: action, body}), [binding]);
  const accountMcp = useCallback<AccountMcpRequest>(async (operation, body) => local(binding.vault, 'profile', {token: await binding.access(), operation, body}), [binding, local]);
  const profile = useAccountProfile(profileRequest);
  const account = binding.account || profile.email;
  const stars = useNoteStars(
    account ? JSON.stringify([origin, account, binding.vault]) : undefined,
    path => path, notify,
  );
  const originalHandler = useRef("");
  const [actionHost, setActionHost] = useState<HTMLDivElement | null>(null);
  const [saveHost, setSaveHost] = useState<HTMLSpanElement | null>(null);
  const [localHandler, setLocalHandler] = useState("");
  const [trash, setTrash] = useState<TrashedFile[]>([]);
  const [trashError, setTrashError] = useState("");
  const [trashKey, setTrashKey] = useState('');
  const trashRows = useMemo(() => trash.map(item => ({key:JSON.stringify([item.external,item.batch,item.path]),
    kind:item.path.endsWith('/') ? 'folder' as const : 'file' as const,path:item.path,item})),[trash]);
  const selectedTrash = trashRows.find(row => row.key === trashKey);
  const readTrash = useCallback(async (entry: TrashEntry) => {
    const row = trashRows.find(row => row.key === entry.key);
    if (!row) throw Error('回收站项目已变化');
    return fromBase64(await local<string>(binding.vault,'read_trash',{item:row.item}));
  },[binding.vault,trashRows]);
  const trashAction: TrashAction = (op,entry) => run(async () => {
    const row = trashRows.find(row => row.key === entry.key);
    if (!row || (op === 'purge' && !(await askAction(`永久删除「${row.path}」及其内容？`, "永久删除")))) return;
    await local(binding.vault,op === 'purge' ? 'purge_trash' : 'restore_file',{item:row.item});
    setTrashError("");
    if (trashKey === row.key) {setTrashKey('');panes.setPane('list');}
    setTrash(await local<TrashedFile[]>(binding.vault,'trash'));
    await load();
  });
  async function emptyTrash() {
    setTrashError("");
    try {
      await local(binding.vault, "empty_trash", { items: trash });
    } finally {
      // A filesystem error can leave a partly emptied trash. Read back the remaining rows.
      setTrashKey("");
      panes.setPane("list");
      try {
        setTrash(await local<TrashedFile[]>(binding.vault, "trash"));
      } catch (error) {
        setTrash([]);
        throw Error(`无法刷新列表，请重新打开回收站。${String(error)}`);
      }
    }
  }
  const [view, setView] = useState("笔记");
  const [pluginBytes, setPluginBytes] = useState<Uint8Array | null>(null),
    [pluginDirty, setPluginDirty] = useState(false);
  const [preferences, setPreferences] = useState<UserPreferences>(
    loadLocalPreferences,
  );
  const preferencesRef = useRef(preferences);
  preferencesRef.current = preferences;
  const panelId = useId();
  const [panelOpen, setPanelOpen] = useState(false);
  const [metadataHost, setMetadataHost] = useState<HTMLDivElement | null>(null);
  const pluginId = localHandler.split(":", 1)[0];
  const markdown = isMarkdownEditor(pluginId), vditor = pluginId === vditorId;
  const rich = useRef<RichWriting | null>(null);
  const source = useRef(new TextFile("")),
    editor = useRef<EditorView | null>(null);
  const vault = binding.vault,
    vaultName = books?.find(book => book.id === vault)?.name ?? binding.name,
    dirty = pluginDirty || text !== saved,
    editing = mode !== "read";
  const pluginDraft=useRef<import("./plugins/PluginEditor").PluginDraft|null>(null);
  const pluginSaver=useRef<(()=>Promise<void>) | null>(null);
  const session=async()=>navigator.onLine ? binding.access().catch(()=>"") : "";
  const reading=useReadingPassword(binding.account==='local' ? '' : vault, {
    state:async()=>local(vault,'reading_state',{token:await session()}),
    change:async body=>{const token=await session();if(token && (body.action==='inspect' || body.action==='protect'))await local(vault,'reading_sync',{token});return local(vault,'reading_change',{token,body});},
    unlocked:async grant=>{if(grant.startsWith('read_'))await local(vault,'reading_sync',{token:await binding.access()});},
    mail:async()=>{await local(vault,'reading_mail',{token:await binding.access()});},verifyURL:(binding.origin || '')+'/#resend',
  }, load, async target=>{
    if(!dirty || !containsEntry(target,path))return true;
    if(!await askAction('当前编辑有尚未保存的修改。','保存并继续',false,'返回编辑'))return false;
    if(pluginDirty){if(!pluginSaver.current)throw Error('请先保存当前文件');await pluginSaver.current();}else await save();return true;
  }, binding.initial?.policy);
  const files=useMemo(()=>reading.ready ? reading.paths(diskFiles) : [],[diskFiles,reading.ready,reading.state]);
  const gate=reading.blocker(path),folderGate=panes.folder && reading.blocker(panes.folder);
  const policyRef=useRef(reading);policyRef.current=reading;
  const openGeneration=useRef(0),needsOpen=useRef('');
  useEffect(()=>{
    if(!reading.ready || gate || folderGate){++openGeneration.current;return;}
    if(path && needsOpen.current===path){needsOpen.current='';void run(()=>open(path,true));}
  },[reading.ready,gate?.path,folderGate && folderGate.path,path]);
  useEffect(()=>{if(gate?.path.endsWith('/') && !folderGate)panes.browse(gate.path);},[gate?.path,folderGate && folderGate.path]);
  const [desktopTransport, setDesktopTransport] = useState(false);
  useEffect(() => { void window.__TAURI__.core.invoke<boolean>('mcp_desktop_available', {}).then(value => setDesktopTransport(value === true)).catch(() => {}); }, []);
  const principal = account || (binding.restoredBinding && `binding:${binding.restoredBinding}`);
  const credentialOwner = principal ? JSON.stringify([origin, principal]) : '';
  const assistantSettings = useMemo<AssistantSettingsStore | undefined>(() => {
    if (!account || account === "local") return undefined;
    async function profile<T>(operation: string, body?: unknown) {
      return local<T>(vault, "profile", { token: await binding.access(), operation, body });
    }
    return {
      load: () => profile("assistantSettings"),
      save: (model, key) => profile("saveAssistantSettings", {model, key}),
      select: model => profile("selectAssistantModel", model),
    };
  }, [account, binding, local, vault]);
  const mcpOrigin = account !== "local" && !binding.requiresLogin ? binding.origin : undefined;
  const nativeMcpRequest = useCallback((message: unknown, token: string) => local(vault, 'profile', {token, operation:'mcpRequest', body:message}), [vault,local]);
  const connection = useMcp({
    accountRequest: mcpOrigin ? nativeMcpRequest : undefined,
    scope: principal && vault ? JSON.stringify([origin, principal, vault]) : '',
    vault, desktop: desktopTransport, backend: nativeBackend((action, args) => local(vault, action, {...args,background:true})),
    dirty: p => dirty && p === path, dirtyPath: dirty ? path : '',
    changed: (target, previous, deleted) => { void run(async () => {
      await load();
      if (dirty || !path || (path !== target && path !== previous)) return;
      if (deleted) { choose(''); setPluginBytes(null); }
      else await open(target, true);
    }); },
  });
  const markdownSettings = markdownPreferences(preferences);
  function updatePluginSetting(pluginId: string, settings: unknown) {
    const next = updatePluginPreferences(
      preferencesRef.current,
      pluginId,
      settings,
    );
    preferencesRef.current = next;
    setPreferences(next);
    saveLocalPreferences(next);
  }
  function changeMode(next: Mode) {
    setMode(next);
    if (
      next !== "edit" && markdown &&
      markdownPreferences(preferencesRef.current).rememberNoteMode
    )
      saveNoteMode(vault, path, next);
  }
  const updateGuard = useRef<PrepareEditor>(async () => false);
  const editorIdle = useRef<((mounted: boolean) => void) | null>(null);
  useEffect(() => {
    if (!busy && editorIdle.current) {
      editorIdle.current(true);
      editorIdle.current = null;
    }
  }, [busy]);
  const pluginModified = useRef(pluginDirty);
  pluginModified.current = pluginDirty;
  const returnToEditor = () => {
    setSettingsOpen(false);
    window.dispatchEvent(new Event("desktop-update-edit"));
  };
  updateGuard.current = async () => {
    if (busy) {
      const mounted = await new Promise<boolean>(resolve => { editorIdle.current = resolve; });
      return mounted && updateGuard.current();
    }
    if (pluginDirty) {
      returnToEditor();
      notify("请先在插件编辑器保存修改，再更新客户端");
      throw Error("请先保存插件中的修改");
    }
    await rich.current?.compositionEnd();
    const isClean = (expected: string) => () => !pluginModified.current && source.current.text === expected;
    if (source.current.text === saved) return isClean(saved);
    returnToEditor();
    if (!await askAction("当前笔记有未保存的修改。保存到本机后再安装新版？", "保存并更新", false, "返回编辑")) return false;
    try {
      setBusy(true);
      const stored = await save();
      if (source.current.text !== stored) throw Error("保存后笔记又有修改，请重新确认更新");
      return isClean(stored);
    } catch (e) { notify(String(e)); throw e; }
    finally { setBusy(false); }
  };
  useEffect(() => {
    const unbind = bindUpdateEditor(() => updateGuard.current());
    return () => {
      unbind();
      editorIdle.current?.(false);
    };
  }, []);
  async function leave() {
    if (!dirty) return true;
    if (!await confirmDiscardEdits()) return false;
    pluginDraft.current = null;
    return true;
  }
  useBeforeUnload(dirty);
  useEffect(() => {
    const check = (e: Event) => {if (dirty) {e.preventDefault();notify("请先保存正在编辑的笔记，再清理本机数据。");}};
    window.addEventListener("wenote-before-cleanup",check);
    return () => window.removeEventListener("wenote-before-cleanup",check);
  },[dirty,notify]);
  const leaveOnClose = useEffectEvent(leave);
  useLayoutEffect(() => bindCloseEditor({ leave: leaveOnClose, notify }), []);
  async function prepareBrowse(target: string) {
    const leavingProtection = path && reading.rules.some(rule =>
      containsEntry(rule.path, path) && !containsEntry(rule.path, target));
    if (!leavingProtection) return true;
    if (!await leave()) return false;
    choose("");
    setText("");
    setSaved("");
    setPluginBytes(null);
    setPluginDirty(false);
    needsOpen.current = "";
    return true;
  }
  async function browseFolder(target: string) {
    if (!await prepareBrowse(target)) return false;
    reading.navigate(target);
    return true;
  }
  async function back() {
    if (busy) return;
    if (panes.pane === "doc") {
      if (!await browseFolder(panes.folder || "")) return;
      panes.setPane("list");
      return;
    }
    if (panes.returnFromTag()) return;
    if (panes.browsingTags) { panes.browse(null); return; }
    if (panes.query) {
      panes.search("");
      return;
    }
    if (panes.folder !== null || panes.starredOnly || panes.recentOnly) {
      const parent = panes.folder ? parentFolder(panes.folder) : null;
      if (!await browseFolder(parent || "")) return;
      panes.browse(parent);
      return;
    }
    openSettings();
  }
  useAndroidBack(phone, back);
  const client = useMemo<ResourceClient>(
    () => ({
      json: async (route) =>
        local(vault, "catalog", {
          token: await binding.access(),
          route,
        }),
      previewImport: async file => {
        const token = await binding.access();
        const upload = crypto.randomUUID();
        const chunkSize = 2 * 1024 * 1024;
        try {
          for (let offset = 0; offset < file.size; offset += chunkSize) {
            const data = base64(new Uint8Array(await file.slice(offset, offset + chunkSize).arrayBuffer()));
            const last = offset + chunkSize >= file.size;
            const result = await local<import("./PortableImport").ImportJob>(vault, "import_chunk", {token, upload, offset, data, last});
            if (last) return result;
          }
          throw Error("请选择有效的 ZIP 文件");
        } catch (error) {
          await local(vault, "discard_import_chunk", {upload}).catch(() => {});
          throw error;
        }
      },
      confirmImport: async (id, folder) => local(vault, "import_action", {token: await binding.access(), id, folder}),
      cancelImport: async id => local(vault, "import_action", {token: await binding.access(), id}),
      createExport: async (scope, portable) => {
        const job=async(grant?:string)=>{await local(vault, "create_export", {readingGrant:grant,
          token: await binding.access(),
          scope,
          mode: portable ? "portable" : null,
        });};if(reading.rules.length)reading.exportWith(job);else await job();
      },
      save: async (kind, id) => {
        const download = async (grant?: string) => local<string>(vault, "download", {
          kind, id, token: await binding.access(), readingGrant: grant,
        });
        if (kind === "export" && reading.rules.length) {
          reading.exportWith(async grant => { notify("已保存到 " + await download(grant), "success"); });
          return;
        }
        return download();
      },
    }),
    [binding,reading.state],
  );
  const [conflictsOpen, setConflictsOpen] = useState(false);
  const conflictAction = useCallback(<T,>(action:string, args?:Record<string, unknown>) => local<T>(vault, action, args),[vault]);
  const tagScope = JSON.stringify([origin, binding.owner, vault, reading.ready, reading.rules]);
  const readableFiles = useMemo(
    () => diskFiles.filter(p => !p.endsWith("/") && revisions[p] && !reading.blocker(p)),
    [diskFiles, revisions, tagScope],
  );
  const tagSource = useLocalTags(tagScope, vault, local, revisions, readableFiles);
  const searchContent = useCallback((query: string) => local<string[]>(vault,"search_notes",{query,paths:files.filter(p=>!p.endsWith("/"))}),[vault,files]);
  const loadBacklinks = useCallback(async (): Promise<Hit[]> => {
    const id = await local<string | null>(vault, "file_id", { path });
    return id ? client.json("/links/backlinks?file_id=" + encodeURIComponent(id)) : [];
  }, [client, path, vault]);
  const [restoring, setRestoring] = useState("");
  async function load() {
    list(await local<Record<string, string>>(vault, "library"));
  }
  useEffect(() => {
    let mounted = true;
    const directory = binding.initial ? Promise.resolve(binding.initial.entries) : local<Record<string,string>>(vault,"library");
    directory.then(async entries => {
      if (!mounted) return;
      list(entries);
      const recent = recentKey && localStorage.getItem(recentKey);
      if (recent && Object.hasOwn(entries, recent)) {
        setRestoring(recent);
        try { await open(recent, true); } finally { if (mounted) setRestoring(""); }
      }
    }).catch(e => {if (mounted) notify(String(e));});
    function synced(event: Event) {
      if ((event as CustomEvent<string>).detail !== vault) return;
      local<Record<string, string>>(vault, "library").then(entries => {
        if (mounted) list(entries);
      }).catch(e => { if (mounted) notify(String(e)); });
    }
    window.addEventListener("notebook-synced", synced);
    return () => { mounted = false; window.removeEventListener("notebook-synced", synced); };
  }, [vault]);
  async function run(fn: () => Promise<unknown>, failed?: (message: string) => void) {
    if (busy || installingDesktopUpdate()) return;
    const writing = editor.current?.hasFocus ? editor.current : rich.current?.focusedView();
    const trigger = document.activeElement;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      if (failed) failed(e instanceof Error ? e.message : String(e));
      else notify(String(e));
    } finally {
      setBusy(false);
      if (writing) resumeWriting(writing, trigger);
    }
  }
  async function open(p: string, discardConfirmed = false, writing = false, expected?: QuickFile) {
    if (expected && (!policyRef.current.ready || !!policyRef.current.blocker(p) !== expected.locked))
      throw Error("笔记已变化，请重新选择");
    const same = !discardConfirmed && p === path && (phone || view === "笔记");
    if (same && !expected) {
      setView("笔记");
      panes.setPane("doc");
      return true;
    }
    if (!discardConfirmed && !same) {
      if (expected) {
        if (dirty && !await confirmDiscardEdits()) return false;
      } else if (!await leave()) return false;
    }
    const generation=++openGeneration.current;
    const navigate = () => {
      if (expected && !same) pluginDraft.current = null;
      if (folderGate && panes.folder && !p.startsWith(panes.folder)) panes.browse(null);
      policyRef.current.navigate(p);
    };
    if(!policyRef.current.ready || policyRef.current.blocker(p)){
      if (expected && (!policyRef.current.ready || policyRef.current.blocker(p)?.path !== p || !expected.locked))
        throw Error("笔记已变化，请重新选择");
      navigate();
      needsOpen.current=p;choose(p);setPluginBytes(null);setBase(null);setText('');setSaved('');setPluginDirty(false);setView('笔记');panes.setPane('doc');return true;
    }
    if (!expected) navigate();
    const plugin = handler(p);
    if (!Object.hasOwn(revisions, p) && navigator.onLine && readingGrants.size > 0 &&
      [...readingGrants.values()].every(grant => grant.startsWith("read_"))) {
      const token = await session();
      if (token) {
        await local(vault, "reading_sync", {token});
        await load();
      }
    }
    const result = await local<{ data: string; hash: string }>(vault, "read_bytes", { path: p }).catch(async error => {
      if (expected) {
        const entries = await local<Versions>(vault, "library");
        list(entries);
        if (entries[p] !== expected.version) throw Error("笔记已变化，请重新选择");
      }
      throw error;
    });
    if(generation!==openGeneration.current || policyRef.current.blocker(p))return false;
    if (expected && result.hash !== expected.version) {
      await load();
      throw Error("笔记已变化，请重新选择");
    }
    if (same) {
      panes.setPane("doc");
      return true;
    }
    const bytes = fromBase64(result.data);
    const doc = openTextDocument(plugin, bytes);
    if (expected) navigate();
    setLocalHandler(handlerKey(p));
    setPluginBytes(doc ? null : bytes);
    setPluginDirty(false);
    source.current = doc ?? new TextFile("");
    setText(source.current.text);
    setSaved(source.current.text);
    setBase(result.hash);
    choose(p);
    if (recentKey) localStorage.setItem(recentKey, p);
    setPanelOpen(false);
    panes.setPane("doc");
    setView("笔记");
    const id = plugin.manifest.id;
    const settings = markdownPreferences(preferencesRef.current);
    setMode(!doc || (phone && !writing) ? "read" : isMarkdownEditor(id)
      ? noteMode(vault, p, settings, id === vditorId, writing) : "edit");
    notify("");
    return true;
  }
  const output: ExportFile = async (name, bytes) => {
    if (binding.android) {
      await window.__TAURI__.core.invoke("mobile_control", {
        action: "exportDocument",
        payload: { name, data: base64(bytes) },
      });
      return;
    }
    const dest = await local<string>(vault, "export_bytes", {
      name,
      data: base64(bytes),
    });
    notify("已保存到 " + dest, "success");
  };
  const batchScope = JSON.stringify([binding.origin, binding.owner || account, vault]);
  const writtenHash = useRef("");
  const localSync = useMemo(() => ({
    vault,
    completedSyncs: () => local<number>(vault, "completed_syncs"),
  }), [local, vault]);
  const entries: EntryIO = {
    local: localSync,
    timeoutPreference: binding.android ? timeoutPreference : undefined,
    setFileUndo: !binding.mobile && !binding.android && /Mac/.test(navigator.platform) ? setFileUndo : undefined,
    batchScope,
    draft: () =>
      dirty
        ? {
            path,
            edit: () => panes.setPane("doc"),
            save: pluginDirty
              ? undefined
              : async () => {
                  const submitted = await save();
                  if (source.current.text !== submitted)
                    throw Error("保存后草稿又有修改，请重试");
                  return writtenHash.current;
                },
          }
        : undefined,
    prepareBatch: async (op, item, reverse) => {
      const prepared = await reading.prepareBatch(op, item, reverse, () => local<Versions>(vault, "library"));
      if (!prepared) return item;
      if (prepared.serverVersions) return prepared;
      const expected = await local<Versions>(vault, "reading_versions", {
        token: await binding.access(), expected: prepared.expected, identities: item.identities ?? {},
      });
      return { ...prepared, expected, serverVersions: true };
    },
    batch: async (operation, items) => {
      const ordinary = items.filter(item => !item.serverVersions);
      const guarded = items.filter(item => item.serverVersions);
      const results = ordinary.length ? await local<BatchResult[]>(vault, "change_entries", { operation, items: ordinary }) : [];
      if (guarded.length) {
        const remote = await local<BatchResult[]>(vault, "reading_batch", {
          token: await binding.access(), operation,
          items: guarded.map(({ key, source, destination, expected, shares, confirm_exposure }) =>
            ({ key, source, destination, expected, shares, confirm_exposure })),
        });
        results.push(...remote.map(item => ({ ...item, serverVersions: true })));
        await reading.refresh(true);
      }
      if (operation === "move" || operation === "delete") {
        for (const item of results.filter((r) => !r.error)) {
          stars.changePaths(
            item.source,
            operation === "move" ? item.destination : undefined,
          );
          if (!path || !containsEntry(item.source, path)) continue;
          const next =
            operation === "move"
              ? item.destination + path.slice(item.source.length)
              : "";
          choose(next);
          if (recentKey) localStorage.setItem(recentKey, next);
          if (!next) {
            setPluginBytes(null);
            setText("");
            setSaved("");
            setPluginDirty(false);
          }
        }
      }
      return results;
    },
    revisions,
    read: async (p) =>
      fromBase64(
        (await local<{ data: string }>(vault, "read_bytes", { path: p })).data,
      ),
    write: async (p, bytes) => {
      await local(vault, "save_bytes", {
        path: p,
        base: null,
        data: base64(bytes),
      });
      notifyEntryChange(batchScope);
    },
    change: async (operation, source, destination, expected) => {
      const affected =
        path && operation !== "copy" && containsEntry(source, path);
      if (affected && dirty) throw Error("请先保存正在编辑的笔记");
      const options=await reading.moveOptions(source,destination,operation);
      const guarded=reading.rules.some(r=>containsEntry(source,r.path) || containsEntry(r.path,source) || (!!destination && containsEntry(r.path,destination)));
      await local(vault, guarded ? "reading_entry" : "change_entry", { ...options, ...(guarded?{token:await binding.access()}:{}),
        operation,
        source,
        destination,
        expected,
      });
      notifyEntryChange(batchScope);
      if (operation !== "copy")
        stars.changePaths(source, operation === "move" ? destination : undefined);
      if (affected) {
        if (operation === "delete") {
          choose("");
          setPluginBytes(null);
          setText("");
          setSaved("");
        } else {
          await open(destination + path.slice(source.length), true);
          if (phone) panes.setPane("list");
        }
      }
    },
    refresh: load,
    output,
    image: (src, alt) => <LocalImage path={path} binding={binding} src={src} alt={alt} />,
    openCreated: async (p) => {
      if (!dirty) await open(p, true, phone);
    },
    print: async (name) => {
      if (binding.android)
        await window.__TAURI__.core.invoke("mobile_control", {
          action: "printNote",
          payload: { name },
        });
      else if (/Mac/.test(navigator.platform))
        await window.__TAURI__.core.invoke("print_note", {});
      else window.print();
    },
  };
  const journal = useJournalPreferences(JSON.stringify([origin, binding.owner || principal || "local", vault]),
    principal && principal !== 'local' && !binding.requiresLogin ? async patch => local(vault, 'journal_settings', {token:await binding.access(), patch}) : undefined, settingsOpen);
  const templateWriter = reading.ready ? {
    authorize: reading.authorizePath, write: entries.write,
    list: async () => {
      const fresh = await local<Versions>(vault, 'library');
      list(fresh);
      return [...Object.entries(fresh).map(([path,hash]) => entryPath(path,hash)), ...reading.rules.map(rule => rule.path)];
    },
  } : undefined;
  const templates = useTemplateCreation(batchScope);
  async function openJournal(target: string, period: string) {
    if (busy || installingDesktopUpdate() || !reading.ready) return false;
    setBusy(true);
    try {
      await reading.authorizePath(target);
      async function find() {
        const fresh = await local<Versions>(vault, "library");
        list(fresh);
        return fresh[target];
      }
      const selected = view === "笔记" && path === target;
      const existing = await find();
      const body = existing === undefined ? await templates.journal(target, period) : "";
      if (body === null) return false;
      if (existing === undefined || !selected || existing !== base) {
        if (!await leave()) return false;
        await ensureJournalFile(existing, () => entries.write(target, utf8.encode(body)), find);
        await open(target, true, existing === undefined);
      }
      panes.browse(parentFolder(target));
      panes.setPane("doc");
      return true;
    } finally { setBusy(false); }
  }
  async function savePlugin(data: Uint8Array) {
    setBusy(true);
    try {
      setBase(
        await local<string>(vault, "save_bytes", {
          path,
          base,
          data: base64(data),
        }),
      );
      await load();
      notify("已保存到本地目录", "success");
    } finally {
      setBusy(false);
    }
  }
  function formatBeforeSave() {
    if (!markdown || !markdownSettings.autoFormatOnSave) return;
    const current = source.current.text,
      formatted = formatMarkdown(current, markdownSettings).text,
      cm = editor.current;
    if (formatted === current) return;
    if (cm && cm.state.doc.toString() === current) {
      applyDocumentText(cm, formatted);
    } else {
      source.current.edit(formatted);
      setText(formatted);
    }
  }
  async function save() {
    await rich.current?.compositionEnd();
    formatBeforeSave();
    const submitted = source.current.text;
    const raw = source.current.serialize();
    const hash = await local<string>(vault, "save", { path, base, text: raw });
    writtenHash.current = hash;
    setBase(hash);
    setSaved(submitted);
    await load();
    notify("已保存到本地目录", "success");
    return submitted;
  }
  function edit(next: string) {
    source.current.edit(next);
    setText(next);
  }
  async function uploadFile(f: File) {
    checkPicture(f);
    if (f.size > 256 << 20) throw Error("图片超过 256 MiB");
    async function stage() {
      const url = await local<string>(vault,"stage_image",{path,name:f.name,media:f.type,data:base64(new Uint8Array(await f.arrayBuffer()))});
      notify("图片已存到本机，保存笔记并同步后将生成正式地址");
      return url;
    }
    const token = await binding.access().catch(() => "");
    const fileID = await local<string | null>(vault, "file_id", { path });
    if (!fileID || !token || !navigator.onLine) return stage();
    const transfer = async <T,>(
      step: string,
      args: Record<string, unknown> = {},
    ) =>
      local<T>(vault, "transfer", {
        token: await binding.access(),
        request: { step, ...args },
      });
    try { return f.size >= multipartThreshold
        ? await multipart(
            f,
            [
              origin || "",
              vault, path,
              (await transfer<{ id: string }>("user")).id,
            ],
            {
              create: (meta, key) => transfer("create", { meta: { ...meta, file_id: fileID }, key }),
              parts: (id) => transfer("parts", { id }),
              put: (id, number, range, hash, data) =>
                transfer("put", {
                  id,
                  number,
                  range,
                  hash,
                  data: base64(data),
                }),
              assemble: (id) => transfer("assemble", { id }),
            },
            notify,
            (slot, complete) =>
              local(vault, "upload_key", { slot, complete }),
          )
        : await local<string>(vault, "upload", {
            path, token,
            name: f.name,
            media: f.type || "application/octet-stream",
            data: base64(new Uint8Array(await f.arrayBuffer())),
          });
    } catch (error) {
      if (/network|connect|offline|error sending request|timed out|failed to fetch/i.test(String(error))) return stage();
      throw error;
    }
  }
  async function attach(input: File[], bookmark?: ReturnType<RichWriting["insertion"]>) {
    const insertHere = bookmark ?? rich.current?.insertion() ?? captureInsertion(editor.current),
      file = source.current;
    const links = [];
    for (const f of input) {
      const url = await uploadFile(f);
      links.push(
        (f.type.startsWith("image/") ? "!" : "") +
          "[" +
          f.name.replace(/[\\\[\]\r\n]/g, "_") +
          "](" +
          url +
          ")",
      );
    }
    const value = "\n" + links.join("\n") + "\n";
    if (file === source.current && !insertHere?.(value) && !bookmark) {
      edit(file.text + value);
      changeMode(markdown ? "split" : "edit");
    }
  }
  const shareClient = useMemo<ShareClient | undefined>(() => {
    if (!binding.origin || !binding.syncSettings) return;
    async function online<T>(action: string, args: Record<string, unknown> = {}) {
      if (!navigator.onLine) throw Error("请联网后使用笔记分享");
      return local<T>(vault, action, { ...args, token: await binding.access() });
    }
    return {
      origin: binding.origin,
      create: async input => {
        const link = await online<{ id: string }>("create_note_link", input).catch(error => {
          // A sync may have refreshed the local file before rejecting a stale revision.
          void load().catch(e => notify(String(e)));
          throw error;
        });
        window.dispatchEvent(new CustomEvent("notebook-synced", { detail: vault }));
        return link;
      },
      list: () => online("list_note_links"),
      revoke: id => online("revoke_note_link", { id }),
    };
  }, [binding, local, vault]);
  const sharing = useNoteShare(shareClient, entries, reading, notify);
  const shareLink = shareClient && { label: "分享", run: () => sharing.open(path, base ?? undefined) };
  const systemShare = binding.android && !pluginBytes;
  const fileContent = pluginBytes ? (
    <PluginEditor
      key={path + localHandler}
      path={path}
      bytes={pluginBytes}
      images={{
        links: async () => local(vault, "catalog", {route: `/resource-urls?path=${encodeURIComponent(path)}`, token: await binding.access()}),
        load: async url => {
          const asset = await local<{type: string; data: string}>(vault, "image", {path, url, token: await binding.access()});
          return `data:${asset.type};base64,${asset.data}`;
        },
      }}
      draft={pluginDraft} draftKey={JSON.stringify([vault,path])} saver={pluginSaver} save={savePlugin}
      output={output}
      dirty={setPluginDirty}
      notify={notify}
      actionHost={actionHost}
      saveHost={saveHost}
    />
  ) : (
    <>
      <div className="document-body" inert={busy}>
        <Document templateFile={isTemplateFile(path, journal.templateDirectory)} openOutline={() => setPanelOpen(true)}
          metadataHost={panelOpen ? metadataHost : null}
          resolveNote={raw => resolvePath(path, raw, files)}
          wikiLinks={markdown ? files : undefined}
          writing={rich}
          upload={uploadFile}
          imageURL={async url => {
            if (!isAsset(url)) return url;
            const asset = await local<{ type: string; data: string }>(vault, "image", { path,url, token: await binding.access().catch(() => "") });
            return `data:${asset.type};base64,${asset.data}`;
          }}
          key={path}
          focusSource={phone && (mode === "edit" || mode === "split")}
          attach={markdown ? (file, bookmark) => run(() => attach([file], bookmark).finally(() => bookmark.cancel?.())) : undefined}
          markdown={markdown} vditor={vditor}
          text={text}
          edit={edit}
          mode={mode}
          setMode={changeMode}
          editor={editor}
          preferences={
            markdown ? markdownSettings : undefined
          }
          onPreferencesChange={
            markdown
              ? (patch) =>
                  updatePluginSetting("com.wenote.md", {
                    ...markdownSettings,
                    ...patch,
                  })
              : undefined
          }
          io={{
            image: (src, alt) => (
              <LocalImage path={path} binding={binding} src={src} alt={alt} />
            ),
            link: (href) => {
              if (
                /^https:\/\/[^/]+\/assets\/asset_[\w-]+$/.test(
                  href,
                )
              ) {
                run(async () => {
                  const dest = await client.save(
                    "asset",
                    new URL(href).pathname.split("/").at(-1)!,
                    "附件",
                  );
                  if (dest) notify("已保存到 " + dest, "success");
                });
                return true;
              }
              if (/^[\w+.-]+:/.test(href)) return false;
              const raw = linkTarget(href);
              const found = resolvePath(path, raw, files);
              if (found) run(() => open(found));
              else notify("找不到目标笔记 · " + raw);
              return true;
            },
          }}
        />
      </div>
    </>
  );
  return <MermaidOutput.Provider value={output}>
    <TagLibrary scope={tagScope} source={reading.ready && view === "笔记" ? tagSource : undefined} dirty={dirty} open={panes.viewTag}>
    <WorkspaceShell navigation={{ panes, scope: JSON.stringify([origin, account, vault]), title: vaultName || "本地笔记库", local: true,
      readable: files.filter(p => !p.endsWith('/') && !reading.blocker(p)), browse: browseFolder,
      open: async p => {
        let opened = false;
        await run(async () => { opened = await open(p); });
        return opened;
      } }} switchFeedback={switching.feedback}
      className={"layout local-layout" + (phone ? " android-phone" : "")}
      data-pane={panes.pane}
      data-columns={panes.columns}
      onPasteCapture={(e) => {
        if ((e.target as Element).closest(".quick-panel")) return;
        if (
          markdown && !pluginBytes &&
          view === "笔记" &&
          editing &&
          e.clipboardData.files.length
        ) {
          e.preventDefault();
          e.stopPropagation();
          run(() => attach(Array.from(e.clipboardData.files)));
        }
      }}
      onKeyDown={(e) => {
        if (
          view === "笔记" &&
          path &&
          !pluginBytes &&
          (e.ctrlKey || e.metaKey) &&
          e.key === "s"
        ) {
          e.preventDefault();
          run(save);
        }
      }}
    >
      <QuickSearch paths={files} entries={entries} active={path}
        stars={stars} reading={reading} name={vaultName || "本地笔记库"}
        disabled={settingsOpen || busy || !!switching.feedback} select={file => open(file.path, false, false, file)}>
      <LibraryPanes key={vault}
        share={shareClient && sharing.open}
        phone={phone}
        stars={stars}
        reading={reading}
        paths={files}
        journal={{preferences: journal, open: openJournal}}
        entries={entries}
        panes={panes}
        active={view === "笔记" ? path : ""}
        busy={busy}
        open={(p) => run(() => open(p))}
        myShares={shareClient ? () => openSettings("我的分享") : undefined}
        devices={binding.syncSettings ? () => openSettings("设备与同步") : undefined}
        vault={<><div className="client-vault-row">{books && (!phone || books.length > 1) ?
          <Choice aria-label="切换笔记库" value={vault} disabled={busy} showSearch={false}
            className={binding.android || binding.mobile ? "mobile-book-select" : undefined}
            getPopupContainer={binding.android || binding.mobile ? trigger => trigger.parentElement! : undefined}
            options={books.map(book => ({value: book.id, label: book.name}))} onChange={switchBook} />
          : <strong className="local-vault">{vaultName || "本地笔记库"}</strong>}
          {view !== "回收站" && vaultManager && <NewVaultShortcut disabled={busy} onClick={newBook}/>}
        </div></>}
        create={setCreateAnchor}
        fromTemplate={templates.document}
        avatar={<SettingsButton avatar={profile.avatar} open={() => openSettings()}/>}
        allNotes={async () => {if (!await leave()) return false; setView("笔记");choose("");setPluginBytes(null);setPluginDirty(false);setSaved(text);return true;}}
        searchContent={searchContent}
        historyKey={binding.owner ? `${binding.owner}:${vault}` : vault}
        trash={{ active: view === "回收站", disabled: busy, open: () => run(async () => {
          if (!await leave()) return;
          setTrash(await local<TrashedFile[]>(vault, "trash"));
          setTrashError("");
          choose(""); setPluginBytes(null); setPluginDirty(false); setSaved(text);
          setView("回收站"); setTrashKey(''); panes.browse(null);
        }), list:<TrashList phone={phone} entries={trashRows} selected={trashKey} select={entry => {
          setTrashKey(entry.key);panes.setPane(entry.kind === 'file' ? 'doc' : 'list');
        }} action={trashAction} canPurge busy={busy} error={trashError} empty={{
          confirmation: `确定永久删除「${vaultName || "当前笔记库"}」本机回收站中的 ${trash.length} 项及其内容？清空后无法恢复。`,
          submit: () => run(emptyTrash, setTrashError),
        }}/> }}
        listActions={
            <label className="file-action" title="导入笔记" aria-label="导入笔记">
              <ImportOutlined />
              <input
                type="file"
                disabled={busy}
                onChange={(e) => {
                  const f = e.currentTarget.files?.[0];
                  e.currentTarget.value = "";
                  if (!f) return;
                  run(async () => {
                    if (!await leave()) return;
                    if (f.size > 16 << 20) throw Error("笔记超过 16 MiB");
                    const raw = new Uint8Array(await f.arrayBuffer());
                    await local(vault, "save_bytes", {
                      path: f.name,
                      base: null,
                      data: base64(raw),
                    });
                    await load();
                    await open(f.name, true);
                  });
                }}
              />
            </label>
        }
        extraActions={<>
            <button disabled={busy} onClick={() => { if (!dirty) setConflictsOpen(true); else notify("请先保存当前修改。"); }}>同步冲突</button>
            <button disabled={busy} onClick={() => run(load)}>
              刷新列表
            </button>
          </>
        }
      />
      {conflictsOpen && <SyncConflicts invoke={conflictAction} close={() => setConflictsOpen(false)} changed={async () => {await load(); if(path) await open(path,true);}} />}
      {createAnchor && <CreateNoteWindow anchor={createAnchor} phone={phone} folder={panes.folder || ""}
        fromTemplate={() => templates.document(panes.folder || "")} paths={files} io={entries} close={() => setCreateAnchor(null)}
        createAtPath={async (target, bytes) => {
          if (!await leave()) return;
          await entries.write(target, bytes);
          await open(target, true, true);
          await load();
        }}
        browse={folder => { setView("笔记"); panes.browse(folder); }} />}
      {namingBook && <LibraryNameDialog title="新建笔记库" label="笔记库名称" initialValue="" action={createdBook ? "重试打开" : "创建"}
        readOnly={!!createdBook} close={() => setNamingBook(false)} save={createAndOpenBook}/>}
      {settingsOpen && <PersonalSettings initialSection={settingsSection} appIcon={<AppIconSettings />} vaultManager={<>{vaultManager && <VaultManager current={vault} list={vaultManager.list} create={newBook} rename={vaultManager.rename} remove={(id, remaining) => {if(id===vault && dirty)throw Error("请先保存当前笔记");return vaultManager.remove(id, remaining, close);}}/>}<DeviceCleanupButtons account={binding.account !== "local"}/></>} journal={{preferences: journal, paths: files, writer:templateWriter}} shares={shareClient && <Sharing client={shareClient} vaults={books || [{id:vault, name:vaultName || vault}]}/>}
        clientUpdate={desktopUpdate.info && <DesktopUpdatePanel/>} serverOrigin={binding.origin} requiresLogin={binding.requiresLogin} mcp={<McpSettings key={credentialOwner} local={connection} request={accountMcp} origin={mcpOrigin}/>} profile={profile} request={profileRequest} phone={phone} close={() => {setSettingsOpen(false); if(path && !dirty && view === "笔记" && originalHandler.current !== handlerKey(path)) void run(() => open(path,true));}} confirmLeave={leave} logout={() => {clearCredential();close();if (binding.logout) binding.logout(); else document.getElementById("logout")?.click();}} sync={binding.syncSettings ? <DeviceSyncSettings
        settings={binding.syncSettings} name={vaultName || vault} allBooks={!!binding.owner || !!binding.android}
        devices={async remove => window.__TAURI__.core.invoke("devices", { origin: binding.origin, token: await binding.access(), remove })}
      /> : <Button onClick={async () => { if (await leave()) close(); }}>登录以同步笔记库</Button>} exportPanel={<Resources vaultName={vaultName || vault} client={client} unavailable={binding.account === "local"} viewFolder={async folder => {
        if (!await leave()) return;
        if (!await binding.synchronize?.()) throw Error("请完成同步后查看导入的笔记");
        await load(); setSettingsOpen(false); setView("笔记"); choose(""); setSaved(text); setPluginDirty(false); setPluginBytes(null); panes.browse(folder ? folder + "/" : null);
      }}/>} preferences={preferences} updatePluginSetting={updatePluginSetting}/>}
      {templates.request && reading.ready && <Suspense fallback={null}><TemplateDialog request={templates.request} preferences={journal} paths={files}
        close={templates.close} reading={reading}
        read={async target => decodeText(await entries.read(target))} create={async (target, body) => {
          await reading.authorizePath(target);
          if (!await leave()) return;
          await entries.write(target, utf8.encode(body));
          await load();
          panes.browse(parentFolder(target));
          await open(target, true, true);
        }} /></Suspense>}
      {reading.dialogs}
      {sharing.dialog}
      <AppShell.Main className="workspace">
        {phone && view !== "笔记" && (
          <header className="phone-head">
            <button aria-label="返回笔记列表" onClick={back}>
              <PhoneIcon name="back" />
            </button>
          </header>
        )}
        {message && (
          <p className="message" role="status">
            {message}
          </p>
        )}
        {!reading.ready ? <p role="status">{reading.error || "正在读取保护状态…"}</p> : view === "笔记" && folderGate && (!path || gate) ? null : view === "笔记" && gate ? <ReadingGate key={gate.path} reading={reading} path={gate.path} back={phone?back:undefined}/> : view !== "笔记" ? (
          selectedTrash?.kind === 'file' ? <TrashDocument key={selectedTrash.key} entry={selectedTrash} read={readTrash} theme={markdownSettings.theme}
            io={{image:entries.image}} action={trashAction} canPurge busy={busy}/> : <article className="trash-blank"/>
        ) : (
          <FindDocument key={JSON.stringify([vault,path,localHandler])} path={path} enabled={!!path && !!base} className={path ? "document" : "blank-document"}>
            {!path && restoring && <p role="status">正在读取「{restoring}」…</p>}
            {!path && !restoring && (
              <>
                <h1>本地笔记库</h1>
                <p>
                  {files.length
                    ? "从文件树打开一篇笔记。"
                    : "新建笔记，或导入本地文件。"}
                </p>
                <Button type="primary" aria-haspopup="dialog" onClick={event => setCreateAnchor(event.currentTarget)}>写一篇笔记</Button>
              </>
            )}
            {path && (
              <>
                <NoteHeading
                  handset={
                    phone
                      ? {
                          back,
                          edit: () => changeMode(markdown ? noteMode(vault, path, markdownSettings, vditor, true) : "edit"),
                        }
                      : undefined
                  }
                  path={path}
                  dirty={dirty}
                  loading={!base && !pluginBytes}
                  star={<StarButton stars={stars} path={path} />}
                  backlinks={<NoteInfoToggle id={panelId} expanded={panelOpen} toggle={() => setPanelOpen(open => !open)} />}
                  mode={mode}
                  change={pluginBytes ? undefined : changeMode}
                  markdown={markdown} vditor={vditor}
                  busy={busy}
                  share={
                    systemShare
                      ? {
                          label: "系统分享",
                          run: () =>
                            run(async () => {
                              if (new Blob([text]).size > 256 * 1024)
                                throw Error("系统文本分享限 256 KiB");
                              await window.__TAURI__.core.invoke(
                                "mobile_control",
                                {
                                  action: "share",
                                  payload: {
                                    title: path,
                                    text: source.current.serialize(),
                                  },
                                },
                              );
                            }),
                        }
                      : shareLink
                  }
                  fileActions={pluginBytes ? <div className="file-actions-slot" ref={setActionHost} /> : null}
                  pluginSave={pluginBytes && <span ref={setSaveHost} />}
                  save={failed => run(async () => {
                    const submitted = text !== saved ? await save() : saved;
                    if (phone && source.current.text === submitted) setMode("read");
                  }, failed)}
                  more={
                    <>
                      {shareLink && systemShare && <button disabled={busy} onClick={shareLink.run}>分享</button>}
                      {!pluginBytes && <button disabled={busy} onClick={() => run(async () => {
                        await output(path.split("/").at(-1)!, await entries.read(path));
                      })}>下载原文件</button>}
                      {!phone && (
                        <button
                          onClick={() =>
                            panes.toggleFocus()
                          }
                        >
                          {panes.columns === 1 ? "退出专注" : "专注模式"}
                        </button>
                      )}
                    </>
                  }
                />
                <NoteFindBar />
                <div className="document-body note-workspace">
                  <div className={pluginBytes ? "note-aux-view" : "note-content"}>{fileContent}</div>
                  {panelOpen && <NoteInfoPanel id={panelId} metadata={setMetadataHost} load={loadBacklinks} open={hit => run(() => open(hit.path))} />}
                </div>
              </>
            )}
          </FindDocument>
        )}
      </AppShell.Main>
      <AssistantPanel readPage={readNativePage} credentialOwner={credentialOwner} key={"assistant:"+connection.scope} connection={connection} folder={panes.folder??""} path={view==='笔记' && !reading.rules.some(r=>containsEntry(r.path,path))?path:''} paths={files.filter(p=>!reading.rules.some(r=>containsEntry(r.path,p)))} openFile={p=>void run(()=>open(p))} accountSettings={assistantSettings}/>
      </QuickSearch>
    </WorkspaceShell>
    </TagLibrary>
  </MermaidOutput.Provider>;
}
void catalogVersion();
const root = createRoot(document.getElementById("desktop-editor")!);
type EmptyLibraryProps = {email:string; root:string; create:(name:string) => Promise<void>; logout:() => void};
function DeviceCleanupButtons({account}:{account:boolean}) {
  function open(mode:string){window.dispatchEvent(new CustomEvent("wenote-cleanup",{detail:{mode}}));}
  return <div className="device-cleanup-buttons">{account && <Button onClick={()=>open("account")}>清理本机副本</Button>}
    <Button onClick={()=>open("device")}>清除本机所有个人数据</Button>
    {document.documentElement.dataset.cleanupOs === "macos" && <Button onClick={()=>open("uninstall")}>卸载 WeNote…</Button>}</div>;
}
function EmptyLibrary(props: EmptyLibraryProps) {
  const [name,setName] = useState("我的笔记");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  return <WorkspaceShell className="empty-library"><AppShell.Main>
    <header><strong>WeNote</strong><span>{props.email}</span><button disabled={busy} onClick={() => {
      window.dispatchEvent(new Event("close-empty-notebooks")); props.logout();
    }}>退出账号</button></header>
    <form onSubmit={async event => {
      event.preventDefault(); if (busy || !name.trim()) return;
      setBusy(true); setError("");
      try {await props.create(name.trim());} catch (e) {setError(String(e));} finally {setBusy(false);}
    }}><h1>创建第一个笔记库</h1><p>笔记库存储位置<br/>{props.root}</p>
      <label>笔记库名称<input required maxLength={100} value={name} onChange={e => setName(e.target.value)}/></label>
      <button className="primary" disabled={busy || !name.trim()}>创建第一个笔记库</button>
      <output role="status">{error}</output>
    </form><DeviceCleanupButtons account/></AppShell.Main></WorkspaceShell>;
}
window.addEventListener("empty-notebooks", event => {
  (document.querySelector("body > main") as HTMLElement).hidden = true;
  root.render(<EmptyLibrary {...(event as CustomEvent<EmptyLibraryProps>).detail}/>);
});
window.addEventListener("close-empty-notebooks", () => {
  root.render(null);
  (document.querySelector("body > main") as HTMLElement).hidden = false;
});
window.addEventListener("open-notebook", (e) => {
  const binding = (e as CustomEvent<Binding>).detail,
    settings = document.querySelector("body > main") as HTMLElement;
  settings.hidden = true;
  root.render(
    <Workspace
      key={JSON.stringify([binding.owner, binding.vault])}
      binding={binding}
      close={() => {
        root.render(null);
        settings.hidden = false;
      }}
    />,
  );
});
