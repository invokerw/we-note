import { DocumentTrail, TreeToggle, useLibraryNavigation } from "./WorkspaceNavigation";
import { fileTree } from "./workspaceTree";
import {
  BookOutlined, ClockCircleOutlined, CloudSyncOutlined, DeleteOutlined, DownOutlined,
  EditOutlined, EyeOutlined, FileOutlined, FolderOpenOutlined, FolderOutlined, FullscreenOutlined,
  HighlightOutlined, PlusOutlined, RightOutlined, ShareAltOutlined, StarFilled, StarOutlined, TagsOutlined,
} from "@ant-design/icons";
import { QuickSearchPull } from "./QuickSearchPull";
import { QuickMenuItem } from "./QuickSearchDialog";
import { TagBrowser } from "./TagBrowser";
import { useTags, tagError, type TagSource } from "./TagLibrary";
import { parseSearch } from "./tags";
import type { JournalPreferences } from "./journal/preferences";
import { FindMenuItem } from "./find/NoteFind";
import { useEntrySelection } from "./useEntrySelection";
import "./batchEntries.css";
import { ReadingGate, LockMark, type Reading } from "./ReadingPassword";
import { Button, Popover } from "antd";
import { AssistantButtonContext } from "./WorkspaceShell";
import type { NoteStars } from "./StarredNotes";
import { MatchText, SearchField, useDocumentMatches, useRecentSearches } from "./LibrarySearch";
import { markdownModes, vditorModes, type DocumentMode } from "./markdown/modes";
import { AppShell } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { PhoneIcon, PhoneSheet } from "./PhoneUI";
import { EntryMenus } from "./EntryMenu";
import {
  entryName,
  isFolder,
  parentFolder,
  type EntryIO,
} from "./libraryEntries";
import {
  lazy, Suspense, useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

const JournalCalendar = lazy(() => import("./journal/JournalCalendar"));

export type AuthStyle = "paper" | "night";

export const authStyleOptions: ReadonlyArray<{
  id: AuthStyle;
  label: string;
  kicker: string;
  title: string;
  description: string;
}> = [
  {
    id: "paper",
    label: "白昼",
    kicker: "CLEAR · KEEP",
    title: "从一页笔记\n开始",
    description: "记录、整理、回看，让每个想法都有位置。",
  },
  {
    id: "night",
    label: "黑夜",
    kicker: "CALM · FOCUS",
    title: "把复杂的事，\n写清楚",
    description: "在安静的空间里，专注于正在发生的思考。",
  },
];

function BrandMark() {
  return (
    <svg
      className="brand-mark"
      viewBox="0 0 44 44"
      role="img"
      aria-label="WeNote 图标"
    >
      <path className="brand-mark-back" d="M12 6h15l7 7v22a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3Z" />
      <path className="brand-mark-front" d="M18 10h11l7 7v18a3 3 0 0 1-3 3H18a3 3 0 0 1-3-3V13a3 3 0 0 1 3-3Z" />
      <path className="brand-mark-fold" d="M29 10v7h7" />
      <path className="brand-mark-line" d="M21 24h8M21 29h6" />
      <path className="brand-mark-spark" d="m10 12 1.1 2.4L13.5 15l-2.4 1.1L10 18.5l-1.1-2.4L6.5 15l2.4-1.1L10 12Z" />
    </svg>
  );
}

export function Brand() {
  return (
    <span className="brand">
      <BrandMark />
      <span>WeNote</span>
    </span>
  );
}

export function Cover({ style = "paper" }: { style?: AuthStyle }) {
  const copy = authStyleOptions.find((item) => item.id === style) || authStyleOptions[0];
  return (
    <div className={`cover-panel auth-style-${style}`} aria-hidden="true">
      <Brand />
      <div className="cover-copy">
        <p className="cover-kicker">{copy.kicker}</p>
        <h2>{copy.title}</h2>
        <p>{copy.description}</p>
      </div>
      <div className="cover-art" aria-hidden="true">
        <span className="note-card note-card-back" />
        <span className="note-card note-card-middle" />
        <span className="note-card note-card-front">
          <i />
          <i />
          <i />
        </span>
        <span className="cover-orbit cover-orbit-one" />
        <span className="cover-orbit cover-orbit-two" />
      </div>
    </div>
  );
}

export function Popup({
  label,
  icon,
  children,
}: {
  label: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  const [shown, show] = useState(false);
  const root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    id = useId();
  useEffect(() => {
    if (!shown) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) show(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        show(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [shown]);
  return (
    <div
      className="popup"
      ref={root}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show(false);
      }}
    >
      <button
        ref={trigger}
        title={label}
        aria-label={label}
        aria-controls={id}
        aria-expanded={shown}
        onClick={() => show(!shown)}
      >
        {icon}
      </button>
      {shown && (
        <div
          className="popup-list"
          id={id}
          onClick={(e) => {
            if ((e.target as Element).closest("button")) {
              show(false);
              trigger.current?.focus();
            }
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}

const textModes = [["read", "预览模式"], ["edit", "源码"]] as const;
const splitModeIcon = <i className="mode-icon" aria-hidden="true" />;
const markdownModeIcons: Record<DocumentMode, ReactNode> = {
  split: splitModeIcon,
  ir: <HighlightOutlined aria-hidden="true" />,
  crepe: <EditOutlined aria-hidden="true" />,
  read: <EyeOutlined aria-hidden="true" />,
};

function NoteTitle({ path, phone }: { path: string; phone: boolean }) {
  const name = entryName(path);
  const [shown, show] = useState(false);
  // Let the stem shrink first. Keep short extensions and version tags visible.
  const extension = name.match(/(?:[-_]v\d{1,4})?\.[^.\s]{1,10}$/i);
  const suffix = extension?.index ? extension[0] : "";
  const { reveal } = useLibraryNavigation();
  const fullName = <div className="note-full-name"><span>{path}</span>
    <Button type="link" onClick={() => { show(false); reveal(parentFolder(path), path); }}>定位到文件夹</Button>
  </div>;
  const title = (
    <button type="button" className="note-title" aria-label="查看完整文件名" aria-expanded={shown}
      onClick={phone ? () => show(true) : undefined}>
      <span>{name.slice(0, name.length - suffix.length)}</span>{suffix && <span>{suffix}</span>}
    </button>
  );
  return (
    <h1 title={path} aria-label={name}>
      {phone ? title : <Popover trigger="click" placement="bottomLeft" open={shown} onOpenChange={show} content={fullName}>{title}</Popover>}
      {phone && shown && <PhoneSheet title="完整文件名" close={() => show(false)} dismissLabel="关闭">{fullName}</PhoneSheet>}
    </h1>
  );
}

export function NoteHeading({
  path,
  mode,
  change,
  markdown,
  vditor,
  save,
  loading,
  pluginSave,
  fileActions,
  share,
  more,
  busy,
  dirty,
  handset,
  star,
  backlinks,
}: {
  star: ReactNode;
  backlinks: ReactNode;
  handset?: {
    back: () => void;
    edit: () => void;
  };
  path: string;
  mode: DocumentMode | "edit";
  change?: (mode: DocumentMode | "edit") => void;
  markdown: boolean;
  vditor: boolean;
  save: (failed: (error: string) => void) => void;
  loading?: boolean;
  pluginSave?: ReactNode;
  fileActions?: ReactNode;
  share?: { label: string; run: () => void };
  more: ReactNode;
  busy: boolean;
  dirty: boolean;
}) {
  const phone = !!handset;
  const { opened, scope, local } = useLibraryNavigation();
  useEffect(() => { if (!loading) opened(path); }, [path, loading, scope]);
  const saved = local ? "已存本机" : "已保存";
  const [sheet, setSheet] = useState<"modes" | "more" | null>(null);
  useEffect(() => { if (!phone) setSheet(null); }, [phone]);
  const [saveError, setSaveError] = useState("");
  useEffect(() => { if (!dirty) setSaveError(""); }, [dirty]);
  const submit = () => {
    setSaveError("");
    save(setSaveError);
  };
  const header = useRef<HTMLElement>(null);
  const [width, setWidth] = useState(0);
  const { setCompactNote, launch } = useContext(AssistantButtonContext)!;
  useLayoutEffect(() => {
    const element = header.current!;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element, { box: "border-box" });
    return () => observer.disconnect();
  }, []);
  // A phone keeps the document mounted but hidden while browsing its list.
  const compact = phone || (width > 0 && width < 768);
  const narrow = width < 480;
  useLayoutEffect(() => {
    if (!compact) return;
    setCompactNote(true);
    return () => setCompactNote(false);
  }, [compact, setCompactNote]);
  const modes = vditor ? vditorModes : markdown ? markdownModes : textModes;
  const current = modes.find(([id]) => id === mode)?.[1] ?? "编辑模式";
  const modeName = narrow ? current.replace(/编辑$|模式$/, "") : current;
  const modeLabel = (
    <span className="mode-label" title={current}>
      {markdown && mode !== "edit" ? markdownModeIcons[mode] : splitModeIcon}
      {width >= 360 && <span className="mode-name">{modeName}</span>}
      <span aria-hidden="true">⌄</span>
    </span>
  );
  const modeChoices = modes.map(([id, label]) => (
    <button key={id} aria-pressed={mode === id} disabled={busy} onClick={() => change?.(id)}>
      {label}
    </button>
  ));
  const phoneAction = handset && change && (
    <button className="phone-edit" disabled={busy || loading}
      onClick={mode === "read" && !dirty ? handset.edit : submit}>
      {mode === "read" ? (dirty ? "保存" : "编辑") : "完成"}
    </button>
  );
  const secondary = (
    <>
      {share && (
        <button className="share-action" aria-label={share.label} title={share.label} disabled={busy} onClick={share.run}>
          {compact ? share.label : (
            <svg width="17" height="17" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M8 5H3v12h13v-5M9 11l8-8m-6 0h6v6" />
            </svg>
          )}
        </button>
      )}
      {backlinks}
    </>
  );
  const menu = (
    <>
      {compact && change && !dirty && !loading && !busy && <div className="note-saved-status">{saved}</div>}
      {handset && change && <button aria-label="编辑模式" onClick={() => setSheet("modes")}>编辑模式 · {current}</button>}
      <QuickMenuItem phone={phone} />
      <FindMenuItem />
      {(phone || narrow) && star}
      {compact && secondary}
      {compact && launch && <button onClick={launch}>展开笔记助手</button>}
      {more}
    </>
  );
  const headerClass = phone ? "phone-head phone-document-head" : "document-head";
  return (
    <>
    <header ref={header} className={`${headerClass} note-heading${compact ? " compact-heading" : ""}`}>
      {phone && !busy && !loading && !sheet && <QuickSearchPull key={path} />}
      {handset && <button aria-label="返回笔记列表" onClick={handset.back}><PhoneIcon name="back" /></button>}
      {!phone && <DocumentTrail path={path} width={width} busy={busy} />}
      <NoteTitle key={headerClass} path={path} phone={phone} />
      <div className={handset ? "phone-document-actions" : "head-actions"}>
        {fileActions}
        {change && !phone && <Popup label="编辑模式" icon={modeLabel}>{modeChoices}</Popup>}
        {handset && change ? phoneAction : (
          <span hidden={compact && !dirty && !busy && !loading}>
            {pluginSave || (
              <button className="save-button" disabled={busy || loading || !dirty} onClick={submit}>
                {busy ? "处理中…" : loading ? "加载中" : dirty ? "保存" : saved}
              </button>
            )}
          </span>
        )}
        {!phone && !narrow && star}
        {!compact && secondary}
        {handset ? (
          <button aria-label="更多操作" aria-haspopup="dialog" onClick={() => setSheet("more")}><PhoneIcon name="more" /></button>
        ) : (
          <Popup label="更多操作" icon="•••">{menu}</Popup>
        )}
      </div>
      {handset && sheet && (
        <PhoneSheet title={sheet === "modes" ? "编辑模式" : "更多操作"} back={sheet === "modes" ? () => setSheet("more") : undefined} close={() => setSheet(null)}>
          <div className="phone-choices" onClick={event => {
            if (!(event.target as Element).closest('[aria-label="编辑模式"]') && (event.target as Element).closest("button")) setSheet(null);
          }}>
            {sheet === "modes" ? modeChoices : menu}
          </div>
        </PhoneSheet>
      )}
    </header>
    {dirty && saveError && (
      <div className="note-save-error" role="status">
        <span>保存失败 · {saveError}</span>
        <Button type="text" danger disabled={busy} onClick={submit}>重试</Button>
      </div>
    )}
    </>
  );
}


export function usePanes() {
  const [query, setQuery] = useState("");
  const [folder, setFolder] = useState<string | null>(null),
    [pane, setPane] = useState<"list" | "doc">("list"),
    [layout, setColumns] = useState(() => {
      try {
        const stored = Number(localStorage.getItem("wenote-workspace-columns"));
        return stored === 1 ? 1 : 3;
      } catch { return 3; }
    });
  const [dismissAssistant, setDismissAssistant] = useState<() => void>();
  // With rail + tree (304px) and assistant (50vw - 230px), the document needs 1108px overall.
  const tight = !!useMediaQuery("(min-width: 1024px) and (max-width: 1107px)");
  const columns = tight && dismissAssistant && layout === 3 ? 2 : layout;
  const chooseColumns = useCallback((next: number) => {
    if (next === 3 && tight) dismissAssistant?.();
    // A collapsed tree is temporary. Only focus and the full workspace are preferences.
    try { localStorage.setItem("wenote-workspace-columns", String(next === 1 ? 1 : 3)); }
    catch { /* Private storage may be disabled. */ }
    setColumns(next);
  }, [tight, dismissAssistant]);
  const tablet = !!useMediaQuery("(min-width: 721px) and (max-width: 1023px)");
  const treeVisible = columns === 3 && (!tablet || pane !== "doc");
  function toggleFocus() {
    chooseColumns(columns === 1 ? 3 : 1);
    setPane(columns === 1 ? "list" : "doc");
  }
  function toggleTree() {
    if (columns === 1) return toggleFocus();
    if (tablet) {
      setColumns(3);
      setPane(treeVisible ? "doc" : "list");
    } else {
      if (!treeVisible && tight) dismissAssistant?.();
      setColumns(treeVisible ? 2 : 3);
    }
  }
  const [recentOnly, showRecent] = useState(false);
  const [location, locate] = useState<{dir: string; path?: string}>();
  function reveal(dir: string, path?: string) {
    chooseColumns(3);
    browse(dir);
    locate({dir, path});
  }
  const [starredOnly, setStarredOnly] = useState(false);
  const [browsingTags, showTags] = useState(false);
  type ReturnTo = { recentOnly: boolean; query: string; folder: string | null; starredOnly: boolean; pane: typeof pane; columns: number; browsingTags: boolean; previous?: ReturnTo };
  const [origin, setOrigin] = useState<ReturnTo>();
  function openTagSearch(value: string, fromTagList: boolean) {
    setOrigin({ recentOnly, query, folder, starredOnly, pane: fromTagList ? "list" : "doc", columns, browsingTags, previous: origin });
    setFolder(null);
    showRecent(false);
    setStarredOnly(false);
    chooseColumns(3);
    setPane("list");
    showTags(false);
    setQuery(value);
  }
  function viewTag(name: string) {
    openTagSearch("#" + name, false);
  }
  function search(value: string) {
    if (!value && returnFromTag()) return;
    if (browsingTags && value) openTagSearch(value, true);
    else setQuery(value);
  }
  function returnFromTag(){
    if (!origin) return false;
    setFolder(origin.folder);
    showRecent(origin.recentOnly);
    setStarredOnly(origin.starredOnly);
    setPane(origin.pane);
    setColumns(origin.columns);
    setQuery(origin.query);
    showTags(origin.browsingTags);
    setOrigin(origin.previous);
    return true;
  }
  function browse(dir: string | null, stars = false, recent = false) {
    showRecent(recent);
    showTags(false);
    setOrigin(undefined);
    setStarredOnly(stars);
    setQuery("");
    setFolder(dir);
    setPane("list");
  }
  return { tablet, tight, dismissAssistant, setDismissAssistant, treeVisible, toggleTree, setFolder, location, reveal, recentOnly, browsingTags, showTags, origin, viewTag, returnFromTag, query, search, folder, starredOnly, browse, pane, setPane, columns, setColumns: chooseColumns, toggleFocus };
}
type Panes = ReturnType<typeof usePanes>;
type Folder = { prefix: string; children: Map<string, Folder> };
function FolderRows({
  node,
  reading,
  active,
  select,
}: {
  node: Folder;
  reading?: Reading;
  active: string | null;
  select: (p: string) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const label = node.prefix.split("/").at(-2) || "我的文件夹";
  return (
    <li>
      <div
        data-library-path={node.prefix}
        className={"folder-row" + (active === node.prefix ? " current" : "")}
      >
        {node.children.size ? (
          <button
            type="button"
            aria-label={(expanded ? "折叠" : "展开") + label}
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "▾" : "▸"}
          </button>
        ) : (
          <span className="indent" />
        )}
        <button
          type="button"
          className="folder-name"
          aria-current={active === node.prefix ? "location" : undefined}
          onClick={() => select(node.prefix)}
        >
          <i className="folder-icon" />
          {label}{reading?.rules.some(r=>r.path===node.prefix) && <LockMark/>}
        </button>
      </div>
      {expanded && !!node.children.size && (
        <ul>
          {Array.from(node.children.values(), (child) => (
            <FolderRows
              key={child.prefix}
              reading={reading} node={child}
              active={active}
              select={select}
            />
          ))}
        </ul>
      )}
    </li>
  );
}
export function FolderTree({ paths, active, select, reading, includeRoot = true }: {
  paths: string[];
  active: string | null;
  select: (path: string) => void;
  reading?: Reading;
  includeRoot?: boolean;
}) {
  const tree = useMemo(() => {
    const root: Folder = { prefix: "", children: new Map() };
    for (const path of paths) {
      let node = root;
      for (const part of path.split("/").slice(0, -1)) {
        if (!node.children.has(part))
          node.children.set(part, {
            prefix: node.prefix + part + "/",
            children: new Map(),
          });
        node = node.children.get(part)!;
      }
    }
    return root;
  }, [paths]);
  return <ul className="folders">{includeRoot
    ? <FolderRows reading={reading} node={tree} active={active} select={select} />
    : Array.from(tree.children.values(), child => <FolderRows reading={reading} key={child.prefix} node={child} active={active} select={select} />)}
  </ul>;
}
export function LibraryPanes({
  fromTemplate,
  paths,
  active,
  open,
  panes,
  vault,
  create,
  trash,
  avatar,
  journal,
  searchContent,
  stars,
  historyKey,
  allNotes,
  listActions,
  entries,
  share,
  reading,
  busy = false,
  myShares, devices, extraActions,
  phone = false,
}: {
  phone?: boolean;
  paths: string[];
  active: string;
  open: (path: string) => void;
  panes: Panes;
  vault?: ReactNode;
  create: (anchor: HTMLElement) => void;
  fromTemplate: (folder: string) => void;
  trash: { active: boolean; open: () => void; disabled?: boolean; list: ReactNode };
  avatar: ReactNode;
  journal?: { preferences: JournalPreferences; open: (path: string, period: string) => Promise<boolean> };
  searchContent: (query: string) => Promise<string[]>;
  stars: NoteStars;
  historyKey: string;
  allNotes?: () => boolean | Promise<boolean>;
  listActions?: ReactNode;
  entries?: EntryIO;
  share?: (path: string) => void;
  reading?: Reading;
  busy?: boolean;
  myShares?: () => void;
  devices?: () => void;
  extraActions?: ReactNode;
}) {
  const { folder, starredOnly, pane, setPane, setColumns, query, search, browsingTags, origin, showTags } = panes;
  const library = useTags();
  const scope = library?.scope;
  const lastScope = useRef(scope);
  useLayoutEffect(() => {
    // A failed connectivity check hides all results. Retain the typed query
    // until the next successful access check can compare the actual rules.
    if (reading?.error && !reading.ready) return;
    if (lastScope.current !== scope && (panes.origin || parseSearch(query).tags.length || parseSearch(query).candidate)) {
      panes.browse(null);
    }
    lastScope.current = scope;
  }, [scope, reading?.error]);
  const { recent, reveal, browse } = useLibraryNavigation();
  const assistant = useContext(AssistantButtonContext);
  const { recentOnly, tablet } = panes;
  const [reverse, sort] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  async function pickFolder(path: string | null) {
    if (trash.active && allNotes && !await allNotes()) return;
    await reveal(path ?? "");
  }
  useEffect(() => {
    const key = async (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        e.key.toLowerCase() === "f"
      ) {
        e.preventDefault();
        if (trash.active && allNotes && !await allNotes()) return;
        if (phone) showTags(false);
        setColumns(3);
        setPane("list");
        requestAnimationFrame(() => input.current?.focus());
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [phone, showTags, setColumns, setPane, allNotes, trash.active]);
  const parsed = useMemo(() => parseSearch(query), [query]);
  const tagged = parsed.tags.length > 0;
  const term = parsed.q.toLowerCase();
  const q = tagged ? query.trim() : term;
  const history = useRecentSearches(historyKey);
  const [currentOnly, setCurrentOnly] = useState(false);
  const [attempt, retry] = useState(0);
  const [response, setResult] = useState<{ query: string; source?: TagSource; hits: Map<string, string[]>; error?: string }>();
  const source = tagged ? library?.source : undefined;
  const result = response?.source === source && response?.query === q ? response : undefined;
  useDocumentMatches(term, active);
  useEffect(() => {
    if (!q || (tagged && !source)) { setResult(undefined); return; }
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const hits = new Map<string, string[]>();
        if (source) {
          for (const hit of await source.search(parsed.tags, term)) hits.set(hit.path, hit.tags);
        } else {
          for (const path of await searchContent(term)) hits.set(path, []);
        }
        if (live) setResult({ query: q, hits, source });
      } catch(e) {
        if (live) setResult({query: q, hits: new Map(), source, error: source ? tagError(source) : String(e)});
      }
    }, 150);
    return () => { live = false; clearTimeout(timer); };
  }, [q, searchContent, source, parsed, term, tagged, attempt]);
  const filtered = Boolean(q || starredOnly || recentOnly);
  const searching = !!q && (!result || !!result.error);
  const matching = useMemo(() => {
    if (!filtered) return paths;
    const opened = new Set(recent);
    return paths.filter(path => {
      if (isFolder(path) || (recentOnly && !opened.has(path)) || (starredOnly && !stars.has(path))) return false;
      if (!q) return true;
      if (currentOnly && folder && !path.startsWith(folder)) return false;
      if (tagged) return result?.hits.has(path) && !reading?.blocker(path);
      return path.toLowerCase().includes(term) || result?.hits.has(path);
    });
  }, [paths, filtered, recent, recentOnly, starredOnly, stars, q, currentOnly, folder, tagged, result, reading, term]);
  // Search has a separate expansion state. Folding a result never changes the library tree.
  const [closed, fold] = useState(new Set<string>());
  const [filteredClosed, foldResults] = useState(new Set<string>());
  const folds = filtered ? filteredClosed : closed;
  const setFolds = filtered ? foldResults : fold;
  const tree = useMemo(() => fileTree(matching, reverse, folds, filtered), [matching, reverse, folds, filtered]);
  const [sheet, showSheet] = useState<'options' | 'batch' | 'review' | 'level'>();
  const selection = useEntrySelection({
    chooseLevel: () => showSheet('level'),
    io: entries, disabled: busy || trash.active || browsingTags,
    paths, rows: tree.visible, selectable: tree.selectable, filtered,
    scope: JSON.stringify([historyKey, browsingTags, query, starredOnly, recentOnly, currentOnly,
      currentOnly && q ? folder : null, trash.active, scope]),
    folder: filtered ? null : folder || '', loading: searching, phone, browse: pickFolder,
  });
  const { commands } = selection;
  useLayoutEffect(() => {
    if (selection.mode && (panes.tight || tablet || phone)) panes.dismissAssistant?.();
  }, [selection.mode, panes.tight, tablet, phone, panes.dismissAssistant]);
  const singleMenu = useRef<((path: string) => void) | null>(null);
  const close = () => showSheet(undefined);
  const scrollTop = useRef(0);
  const fullTree = !filtered && !browsingTags && !trash.active;
  useLayoutEffect(() => {
    if (selection.list.current) selection.list.current.scrollTop = fullTree ? scrollTop.current : 0;
    foldResults(new Set());
  }, [fullTree, query, recentOnly, starredOnly, currentOnly]);
  function unfold(dir: string) {
    fold(previous => {
      const next = new Set(previous);
      for (let parent = dir; parent; parent = parentFolder(parent)) next.delete(parent);
      return next;
    });
  }
  function scrollTo(path: string) {
    requestAnimationFrame(() => {
      const row = selection.list.current?.querySelector<HTMLElement>(`.entry-row[data-library-path="${CSS.escape(path)}"]`);
      row?.scrollIntoView({ block: 'nearest' });
    });
  }
  useLayoutEffect(() => {
    if (!active || trash.active || reading?.blocker(active)) return;
    const dir = parentFolder(active);
    if (!filtered) {
      panes.setFolder(dir);
      unfold(dir);
      scrollTo(active);
    }
  }, [active]);
  useLayoutEffect(() => {
    // Selecting a creation target only needs its ancestors visible. Explicit reveals open it too.
    if (folder) unfold(parentFolder(folder));
  }, [folder]);
  useLayoutEffect(() => {
    if (!panes.location) return;
    const {dir, path} = panes.location;
    unfold(dir);
    if (dir || path) scrollTo(path || dir);
    else if (selection.list.current) selection.list.current.scrollTop = 0;
  }, [panes.location]);
  function toggleFolder(dir: string) {
    setFolds(previous => {
      const next = new Set(previous);
      if (next.has(dir)) next.delete(dir);
      else next.add(dir);
      return next;
    });
  }
  async function clickFolder(path: string, hasChildren: boolean) {
    if (filtered || !hasChildren || reading?.blocker(path)) return pickFolder(path);
    if (folder !== path) {
      if (!await browse(path)) return;
      panes.setFolder(path);
    }
    toggleFolder(path);
  }
  async function switchView(view: 'notes' | 'recent' | 'stars' | 'tags') {
    if (trash.active && allNotes && !await allNotes()) return;
    if (!await browse('')) return;
    panes.browse(null, view === 'stars', view === 'recent');
    if (!phone) setColumns(3);
    if (view === 'tags') showTags(true);
  }
  function menuCommand(action: () => void) {
    close();
    action();
  }
  const journalButtons = journal?.preferences.visible && <Suspense fallback={<div className="journal-placeholder" aria-hidden="true" />}>
    <JournalCalendar {...journal} open={(path, period) => {
      close();
      return journal.open(path, period);
    }} active={trash.active ? '' : active} disabled={busy || !journal.preferences.ready || !reading?.ready} />
  </Suspense>;
  const shareButton = myShares && <button className="my-shares" onClick={() => menuCommand(myShares)}><ShareAltOutlined aria-hidden="true" />我的分享</button>;
  const syncButton = devices && <button title="设备与同步" aria-label="设备与同步" onClick={() => menuCommand(devices)}><CloudSyncOutlined aria-hidden="true" />同步</button>;
  const trashButton = <button className="sidebar-trash" aria-current={trash.active ? 'page' : undefined} disabled={trash.disabled}
    onClick={() => menuCommand(() => { if (!phone) setColumns(3); trash.open(); })}><DeleteOutlined aria-hidden="true" />回收站</button>;
  const recentButton = <button aria-current={recentOnly && !trash.active ? 'page' : undefined}
    onClick={() => menuCommand(() => switchView('recent'))}><ClockCircleOutlined aria-hidden="true" />最近</button>;
  const tagButton = <button aria-current={(browsingTags || origin?.browsingTags) && !trash.active ? 'page' : undefined}
    disabled={!entries} onClick={() => menuCommand(() => switchView('tags'))}><TagsOutlined aria-hidden="true" />标签</button>;
  const noteButton = <button aria-label={phone ? '笔记' : '全部笔记'} aria-current={!starredOnly && !recentOnly && !browsingTags && !trash.active && !origin ? 'page' : undefined}
    onClick={() => switchView('notes')}><BookOutlined aria-hidden="true" />笔记</button>;
  const starButton = <button aria-current={starredOnly && !trash.active ? 'page' : undefined}
    onClick={() => switchView('stars')}><StarOutlined aria-hidden="true" />加星</button>;
  const rail = <AppShell.Navbar className="sidebar workspace-rail" aria-label="笔记库导航">
    {avatar}{recentButton}{noteButton}{starButton}{tagButton}
    <div className="rail-bottom">
      {trashButton}{syncButton}
      <button aria-label="专注写作" title="专注写作" onClick={panes.toggleFocus}><FullscreenOutlined aria-hidden="true" />专注</button>
    </div>
  </AppShell.Navbar>;
  const receipts = <>
    <button aria-label={commands.undoLabel} disabled={!commands.canUndo} onClick={() => menuCommand(commands.undo)}>
      {commands.undoLabel}{!phone && <kbd>{selection.mac ? '⌘Z' : 'Ctrl+Z'}</kbd>}
    </button>
    <button disabled={!commands.hasDetails} onClick={() => menuCommand(commands.showDetails)}>上次文件操作…</button>
  </>;
  const options = <>
    <QuickMenuItem phone={phone} close={close} />
    <button aria-label="切换排序" aria-pressed={reverse} onClick={() => menuCommand(() => sort(!reverse))}>
      {reverse ? '切换为名称升序' : '切换为名称降序'}
    </button>
    <button onClick={() => menuCommand(() => setFolds(new Set([...tree.children.keys()].filter(Boolean))))}>折叠全部</button>
    <button onClick={() => menuCommand(() => setFolds(new Set()))}>展开全部</button>
    {phone && <>{assistant?.launch && <button onClick={() => menuCommand(assistant.launch!)}>展开笔记助手</button>}{recentButton}{tagButton}{journalButtons}{shareButton}{trashButton}{syncButton}{listActions}</>}
    {receipts}{extraActions}
  </>;
  const review = <button className="review-selection" aria-live="polite" disabled={!selection.count} onClick={() => showSheet('review')}>
    已选 {selection.count} 项<DownOutlined aria-hidden="true" />
  </button>;
  const treeHeader = <div className={phone ? 'phone-head phone-library-head tree-header' : 'tree-header'}>
    {selection.mode ? <>{review}<button onClick={selection.exit}>取消</button></> : <>
      {phone && avatar}
      {phone && (trash.active || browsingTags || recentOnly) ? <h1>{trash.active ? '回收站' : browsingTags ? '标签' : '最近'}</h1> : vault}
      {!trash.active && !browsingTags && entries && <button className="batch-select-trigger" disabled={busy} onClick={selection.enter}>选择</button>}
      {phone ? <button aria-label="文件树更多" aria-haspopup="dialog" onClick={() => showSheet('options')}><PhoneIcon name="more" /></button>
        : !trash.active && <Popup label="文件树更多" icon={<PhoneIcon name="more" />}>{options}</Popup>}
    </>}
  </div>;
  const noSelection = !selection.count || commands.busy || busy;
  const batchOptions = <>
    <button disabled={searching} onClick={() => menuCommand(selection.all)}>{filtered ? '全选结果' : selection.level === undefined ? '全选本层…' : `全选本层 · ${entryName(selection.level)}`}</button>
    <button disabled={noSelection} onClick={() => menuCommand(() => selection.act('copy'))}>复制到…</button>
    {!selection.mac && <button disabled={noSelection} onClick={() => menuCommand(() => selection.clipboard('move'))}>剪切</button>}
    <button disabled={noSelection} onClick={() => menuCommand(() => selection.clipboard('copy'))}>复制项目</button>
    <button disabled={noSelection} onClick={() => menuCommand(() => selection.act('group'))}>新建文件夹并移入…</button>
    {phone && selection.count === 1 && <button onClick={() => menuCommand(() => { singleMenu.current?.(selection.effective[0]); selection.exit(); })}>项目操作…</button>}
    {phone && selection.count === 1 && !isFolder(selection.effective[0]) && <button disabled={!stars.ready} onClick={() => menuCommand(() => stars.toggle(selection.effective[0]))}>
      {stars.has(selection.effective[0]) ? '取消加星' : '加星'}
    </button>}
    <button onClick={() => sort(!reverse)}>{reverse ? '切换为名称升序' : '切换为名称降序'}</button>
    {receipts}
  </>;
  const actions = <div className={phone ? 'phone-tabs batch-phone-actions tree-actions' : 'batch-bar tree-actions'} role="toolbar" aria-label="批量操作">
    <button className="tree-move" disabled={noSelection} onClick={() => selection.act('move')}><FolderOpenOutlined aria-hidden="true" />{phone ? '移动' : '移动到…'}</button>
    <button className="tree-delete" disabled={noSelection} onClick={() => selection.act('delete')}><DeleteOutlined aria-hidden="true" />删除</button>
    {phone ? <button onClick={() => showSheet('batch')}><PhoneIcon name="more" />更多</button>
      : <Popup label="批量更多操作" icon={<PhoneIcon name="more" />}>{batchOptions}</Popup>}
  </div>;
  const searchBar = <div className="list-search">
    <SearchField input={input} query={query} change={search}
      folder={folder} currentOnly={currentOnly} setCurrentOnly={setCurrentOnly} starredOnly={starredOnly} history={history} />
  </div>;
  useEffect(() => {
    if (!selection.mode && sheet !== 'options') close();
  }, [selection.mode]);
  useEffect(() => { if (!phone) close(); }, [phone]);
  const gate = !filtered && folder && reading?.blocker(folder);
  const emptyMessage = starredOnly ? '还没有加星的笔记。右键笔记或点击笔记右上角的星形按钮即可加星。'
    : recentOnly ? '还没有最近打开的笔记' : '此处还没有笔记';
  return (
    <EntryMenus singleMenu={singleMenu} fromTemplate={fromTemplate} selection={selection} share={share} paths={paths} phone={phone}
      stars={stars} reading={reading} io={busy ? undefined : entries}
      onChange={(src, dst) => {
        if (!src) pickFolder(dst);
        else if (folder !== null && folder.startsWith(src)) pickFolder(dst ? dst + folder.slice(src.length) : parentFolder(src));
      }}>
      {!phone && rail}
      {!phone && (!active || gate || reading?.blocker(active)) && !panes.treeVisible && <div className="empty-tree-toggle"><TreeToggle /></div>}
      {!phone && tablet && panes.treeVisible && !selection.mode && <button className="tree-scrim" aria-label="关闭文件树" onClick={() => setPane('doc')} />}
      {commands.feedback}{commands.modal}
      {selection.box && <div aria-hidden="true" className="entry-marquee" style={selection.box} />}
      {sheet === 'options' && <PhoneSheet title="文件树更多" close={close}><div className="tree-options" onClick={event => {
        if ((event.target as Element).closest('button') && !(event.target as Element).closest('.journal-calendar')) close();
      }}>{options}</div></PhoneSheet>}
      {sheet === 'batch' && <PhoneSheet title="批量操作" close={close}><div className="tree-options">{batchOptions}</div></PhoneSheet>}
      {sheet === 'level' && <PhoneSheet title="选择范围" close={close}>
        <div className="tree-options">{[...tree.children.keys()].map(dir => <button key={dir} aria-pressed={dir === (folder || '')}
          onClick={() => { selection.selectChildren(dir); close(); }}>{dir || '我的文件夹'}</button>)}</div>
      </PhoneSheet>}
      {sheet === 'review' && selection.mode && <PhoneSheet title={`已选 ${selection.count} 项`} close={close} dismissLabel="完成">
        <ul className="selected-paths">{selection.effective.map(p => <li key={p}>{p}</li>)}</ul>
      </PhoneSheet>}
      <section className="note-list-pane tree-pane" aria-label="文件树" data-selecting={selection.mode || undefined}>
        {!phone && !trash.active && <>
          {searchBar}
          <div className="tree-create">
            <Button type="primary" icon={<PlusOutlined />} className="create-button" aria-label="新建笔记" aria-haspopup="dialog"
              disabled={busy || !entries} onClick={e => create(e.currentTarget)}>新建</Button>
            {listActions}
          </div>
          <div className="tree-shortcuts">{journalButtons}{shareButton}</div>
        </>}
        {treeHeader}
        {(browsingTags || tagged) && !trash.active && !reading?.ready && reading?.error &&
          <p role="alert">无法读取标签，请检查连接后重试 <Button onClick={() => reading.refresh(true)}>重试</Button></p>}
        <TagBrowser key={scope} visible={browsingTags && !trash.active && !!library} title={!phone} choose={name => search("#" + name)} drawer={null} />
        {trash.active ? <>
          {!phone && <div className="list-title trash-list-title"><h1>回收站</h1></div>}
          {trash.list}
        </> : browsingTags ? null : <>
          {origin && <div className="tag-return"><Button type="text" aria-label={origin.browsingTags ? '返回标签' : '返回'} onClick={panes.returnFromTag}>
            ‹ {origin.browsingTags ? '标签' : '返回'}</Button></div>}
          {phone && searchBar}
          {selection.dragLabel && <span className="batch-drag-label" role="status">{selection.dragLabel}</span>}
          {tagged && <small className="tag-status" role="status">{starredOnly ? '加星 · ' : currentOnly && folder ? folder.slice(0,-1) + ' · ' : ''}<span>搜索结果 · {searching ? '尚未完成' : matching.length + ' 篇'}</span></small>}
          {q && (!tagged || library) && !result && <small role="status">{tagged ? '正在整理标签…' : '正在搜索…'}</small>}
          {q && result?.error && <p role="alert">{result.error} <Button onClick={() => { setResult(undefined); retry(n => n + 1); }}>重试</Button></p>}
          {gate && reading && <ReadingGate key={gate.path} path={gate.path} reading={reading} back={() => pickFolder(parentFolder(gate.path))} />}
          <div ref={selection.list} onPointerDown={selection.marquee} data-virtual={filtered || undefined}
            onScroll={e => { if (fullTree) scrollTop.current = e.currentTarget.scrollTop; }}
            className="list-scroll file-tree" role="tree" aria-label="笔记和文件夹" aria-multiselectable="true"
            data-library-path={folder || ''} data-library-background tabIndex={0}>
            {phone && pane === 'list' && !selection.mode && !busy && !commands.busy && !sheet && <QuickSearchPull />}
            {tree.visible.map(path => {
              const dir = isFolder(path), name = entryName(path), expanded = !folds.has(path);
              const depth = path.replace(/\/$/, '').split('/').length;
              const locked = reading?.rules.some(r => r.path === path);
              const current = dir ? folder === path : active === path;
              const canSelect = !dir || !filtered;
              const selected = selection.selected(path);
              const hasChildren = tree.children.has(path);
              const icon = locked ? <LockMark /> : dir ? (expanded && hasChildren ? <FolderOpenOutlined aria-hidden="true" /> : <FolderOutlined aria-hidden="true" />) : <FileOutlined aria-hidden="true" />;
              return <div key={path} className={'entry-row' + (dir ? ' folder-row' : '')} data-library-path={path}
                data-reading={!dir && current || undefined} data-selected={selected || undefined} data-cut={selection.cut(path) || undefined}
                role="treeitem" aria-level={depth} aria-expanded={hasChildren ? expanded : undefined} aria-selected={canSelect ? selected : undefined}
                style={{ '--depth': Math.min(depth - 1, phone ? 4 : 7) } as React.CSSProperties}
                draggable={!!entries && canSelect && !phone && !commands.busy && !busy}>
                {selection.checkbox(path)}
                {hasChildren ? <button className="tree-expander" aria-expanded={expanded} aria-label={(expanded ? '折叠' : '展开') + name}
                  onClick={() => toggleFolder(path)}>{expanded ? <DownOutlined aria-hidden="true" /> : <RightOutlined aria-hidden="true" />}</button> : <span className="tree-spacer" />}
                <button className={'entry' + (dir ? ' folder-name' : '') + (current ? ' current' : '')}
                  aria-label={name} aria-pressed={selection.mode && canSelect ? selected : undefined}
                  aria-description={selection.inherited(path) ? '随上级文件夹' : stars.has(path) ? '已加星' : path}
                  title={path} disabled={busy || commands.busy} aria-current={current ? dir ? 'location' : 'page' : undefined}
                  onFocus={() => selection.focus(path)}
                  onClick={e => selection.click(path, e, () => {
                    history.remember(query);
                    if (!dir) { if (!filtered && active === path) panes.setFolder(parentFolder(path)); open(path); }
                    else clickFolder(path, hasChildren);
                  })}>
                  <span className="tree-kind">{icon}</span>
                  <TreeName name={name} folder={dir} term={term} />
                  {!dir && stars.has(path) && <StarFilled className="tree-star" aria-label="已加星" />}
                </button>
              </div>;
            })}
            {!matching.length && !searching && <p className="list-empty">{q ? '没有匹配的笔记' : emptyMessage}</p>}
          </div>
          {!phone && selection.mode && actions}
        </>}
      </section>
      {phone && pane !== 'doc' && (selection.mode ? actions : <nav className="phone-tabs" aria-label="笔记库导航">
        {noteButton}<button className="phone-new" aria-label="新建" aria-haspopup="dialog" disabled={busy || !entries}
          onClick={e => create(e.currentTarget)}><i><PhoneIcon name="new" /></i>新建</button>{starButton}
      </nav>)}
    </EntryMenus>
  );
}

function TreeName({ name, folder, term }: { name: string; folder: boolean; term: string }) {
  const suffix = !folder && !term && name.match(/(?:[-_]v\d{1,4})?\.[^.\s]{1,10}$/i);
  if (!suffix || !suffix.index) return <span className="tree-name"><MatchText text={name} term={term} /></span>;
  return <span className="tree-name"><span>{name.slice(0, suffix.index)}</span><span>{suffix[0]}</span></span>;
}
