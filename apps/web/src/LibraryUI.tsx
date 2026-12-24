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
import { TagsOutlined, AppstoreOutlined, EditOutlined, EyeOutlined, HighlightOutlined, PlusOutlined, StarOutlined } from "@ant-design/icons";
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
  const fullName = <div className="note-full-name">{path}</div>;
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
  const compact = width > 0 && width < 768;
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
      {compact && change && !dirty && !loading && !busy && <div className="note-saved-status">已保存</div>}
      {compact && !dirty && phoneAction}
      <QuickMenuItem phone={phone} />
      <FindMenuItem />
      {narrow && star}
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
      <NoteTitle key={headerClass} path={path} phone={phone} />
      <div className={handset ? "phone-document-actions" : "head-actions"}>
        {fileActions}
        {change && (handset ? (
          <button aria-label="编辑模式" aria-description={current} aria-haspopup="dialog" onClick={() => setSheet("modes")}>{modeLabel}</button>
        ) : (
          <Popup label="编辑模式" icon={modeLabel}>{modeChoices}</Popup>
        ))}
        {handset && change ? ((!compact || dirty) && phoneAction) : (
          <span hidden={compact && !dirty && !busy && !loading}>
            {pluginSave || (
              <button className="save-button" disabled={busy || loading || !dirty} onClick={submit}>
                {busy ? "处理中…" : loading ? "加载中" : dirty ? "保存" : "已保存"}
              </button>
            )}
          </span>
        )}
        {!narrow && star}
        {!compact && secondary}
        {handset ? (
          <button aria-label="更多操作" aria-haspopup="dialog" onClick={() => setSheet("more")}><PhoneIcon name="more" /></button>
        ) : (
          <Popup label="更多操作" icon="•••">{menu}</Popup>
        )}
      </div>
      {handset && sheet && (
        <PhoneSheet title={sheet === "modes" ? "编辑模式" : "更多操作"} close={() => setSheet(null)}>
          <div className="phone-choices" onClick={event => {
            if ((event.target as Element).closest("button")) setSheet(null);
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
  const [query, search] = useState("");
  const [folder, setFolder] = useState<string | null>(null),
    [pane, setPane] = useState<"nav" | "list" | "doc">("list"),
    [columns, setColumns] = useState(() => {
      try {
        const stored = Number(localStorage.getItem("wenote-workspace-columns"));
        return [1, 2].includes(stored) ? stored : 3;
      } catch {
        return 3;
      }
    });
  const beforeFocus = useRef(3);
  const chooseColumns = useCallback((next: number) => {
    if (next !== 1) beforeFocus.current = next;
    try {
      localStorage.setItem("wenote-workspace-columns", String(next));
      if (next !== 1) localStorage.setItem("wenote-workspace-expanded", String(next));
    } catch { /* Storage can be disabled in a private browser. */ }
    setColumns(next);
  }, []);
  function toggleFocus() {
    if (columns !== 1) return chooseColumns(1);
    let previous = beforeFocus.current;
    try {
      if (localStorage.getItem("wenote-workspace-expanded") === "2") previous = 2;
    } catch { /* Use the layout remembered for this session. */ }
    chooseColumns(previous);
  }
  const [starredOnly, setStarredOnly] = useState(false);
  const [browsingTags, showTags] = useState(false);
  type ReturnTo = { query: string; folder: string | null; starredOnly: boolean; pane: typeof pane; columns: number; browsingTags: boolean; previous?: ReturnTo };
  const [origin, setOrigin] = useState<ReturnTo>();
  function viewTag(name: string, fromTagList = false) {
    setOrigin({ query, folder, starredOnly, pane: fromTagList ? "list" : "doc", columns, browsingTags, previous: origin });
    setFolder(null);
    setStarredOnly(false);
    if (columns === 1) setColumns(2);
    setPane("list");
    showTags(false);
    search("#" + name);
  }
  function returnFromTag(){
    if (!origin) return false;
    setFolder(origin.folder);
    setStarredOnly(origin.starredOnly);
    setPane(origin.pane);
    setColumns(origin.columns);
    search(origin.query);
    showTags(origin.browsingTags);
    setOrigin(origin.previous);
    return true;
  }
  function browse(dir: string | null, stars = false) {
    showTags(false);
    setOrigin(undefined);
    setStarredOnly(stars);
    search("");
    setFolder(dir);
    setPane("list");
  }
  return { browsingTags, showTags, origin, viewTag, returnFromTag, query, search, folder, starredOnly, browse, pane, setPane, columns, setColumns: chooseColumns, toggleFocus };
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
  dates,
  sizes,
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
  onBrowse,
  listActions,
  entries,
  share,
  reading,
  busy = false,
  libraryTitle,
  phone = false,
}: {
  phone?: boolean;
  paths: string[];
  dates?: Map<string, string>;
  sizes?: Map<string, number | undefined>;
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
  onBrowse?: (path:string)=>Promise<boolean>;
  listActions?: ReactNode;
  entries?: EntryIO;
  share?: (path: string) => void;
  reading?: Reading;
  busy?: boolean;
  libraryTitle: string;
}) {
  const { folder, starredOnly, pane, columns, setPane, setColumns } = panes;
  const { query, search, browsingTags, origin, showTags } = panes;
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
  const tablet = useMediaQuery("(min-width: 721px) and (max-width: 1023px)") && !phone;
  const drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = drawer.current;
    if (!dialog || !tablet || pane !== "nav") return;
    dialog.showModal();
    return () => dialog.close();
  }, [tablet, pane]);
  const [reverse, sort] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  async function pickFolder(path: string | null) {
    if (trash.active && path !== null && allNotes && !await allNotes()) return;
    if(onBrowse && !await onBrowse(path || ""))return;
    reading?.navigate(path || "");
    panes.browse(path);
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
        showTags(false);
        setColumns(3);
        setPane("list");
        requestAnimationFrame(() => input.current?.focus());
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [setColumns, setPane, allNotes, trash.active]);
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
  const { directories, notes } = useMemo(() => {
    const counts = new Map<string, number>();
    const notes: string[] = [];
    for (const path of paths) {
      if (starredOnly && (isFolder(path) || !stars.has(path))) continue;
      if (q) {
        if (currentOnly && folder && !path.startsWith(folder)) continue;
        if (tagged) {
          if (result?.hits.has(path) && !reading?.blocker(path)) notes.push(path);
          continue;
        }
        const lowerPath = path.toLocaleLowerCase();
        if (!isFolder(path) && (lowerPath.includes(q) || (result?.query === q && result.hits.has(path)))) notes.push(path);
        if (starredOnly) continue;
        let slash = path.indexOf("/");
        while (slash >= 0) {
          const dir = path.slice(0, slash + 1);
          if ((!currentOnly || !folder || (dir.startsWith(folder) && dir !== folder)) && entryName(dir).toLocaleLowerCase().includes(q)) counts.set(dir,(counts.get(dir) || 0) + (isFolder(path) ? 0 : 1));
          slash = path.indexOf("/",slash+1);
        }
        continue;
      }
      if (folder !== null) {
        if (!path.startsWith(folder)) continue;
        const end = path.indexOf("/", folder.length);
        if (end !== -1) {
          const dir = path.slice(0, end + 1);
          counts.set(dir, (counts.get(dir) || 0) + (isFolder(path) ? 0 : 1));
          continue;
        }
      }
      if (!isFolder(path)) notes.push(path);
    }
    const collator = new Intl.Collator("zh-CN", { numeric: true });
    const compare = (a: string, b: string) =>
      (reverse ? -1 : 1) * collator.compare(a, b);
    return {
      directories: Array.from(counts).sort(([a], [b]) => compare(a, b)),
      notes: notes.sort(compare),
    };
  }, [paths, q, folder, reverse, currentOnly, result, starredOnly, stars, tagged]);
  const shownRows = useMemo(
    () => [...directories.map(([p]) => p), ...notes],
    [directories, notes],
  );
  const searching = !!q && (result?.query !== q || !!result.error);
  const destination = q || starredOnly ? null : folder;
  const selection = useEntrySelection({
    io: entries,
    disabled: busy || trash.active || browsingTags,
    paths,
    rows: shownRows,
    scope: JSON.stringify([
      historyKey,
      browsingTags,
      folder,
      query,
      starredOnly,
      currentOnly,
      trash.active,
    ]),
    folder: destination,
    loading: searching,
    phone,
    browse: pickFolder,
  });
  const { commands } = selection;
  const [options, showOptions] = useState(false);
  function menuCommand(action: () => void) {
    showOptions(false);
    action();
  }
  const listMenuItems = <>
    <QuickMenuItem phone={phone} close={() => showOptions(false)} />
    {phone && selection.ios && !selection.mode && <button onClick={() => menuCommand(selection.enter)}>选择</button>}
    <button aria-label={commands.undoLabel} disabled={!commands.canUndo} onClick={() => menuCommand(commands.undo)}>
      {commands.undoLabel}{!phone && <kbd>{selection.mac ? "⌘Z" : "Ctrl+Z"}</kbd>}
    </button>
    <button disabled={!commands.hasDetails} onClick={() => menuCommand(commands.showDetails)}>上次文件操作…</button>
  </>;
  const listMenu = entries && (phone ? <button aria-label="列表更多" aria-haspopup="dialog" onClick={() => showOptions(true)}><PhoneIcon name="more" /></button>
    : <Popup label="列表更多" icon={<PhoneIcon name="more" />}>{listMenuItems}</Popup>);
  const selectTrigger = entries && !(selection.ios && phone) && <button className="batch-select-trigger" onClick={selection.enter}>选择</button>;
  const tools = (
    <>
      <button disabled={searching} onClick={selection.all}>
        全选
      </button>
      <button
        disabled={!selection.count || commands.busy}
        onClick={() => selection.act("move")}
      >
        移动到…
      </button>
      {!selection.handheld && commands.recent.length > 0 && (
        <Popup label="最近移动目标" icon="▾">
          {commands.recent.map((p) => (
            <button
              key={p}
              disabled={!selection.count}
              onClick={() => selection.act("move", p)}
            >
              移到 {p || "我的文件夹"}
            </button>
          ))}
        </Popup>
      )}
      <Popup label="批量更多操作" icon="•••">
        <button disabled={!selection.count} onClick={() => selection.act("copy")}>
          复制到…
        </button>
        {!selection.mac && (
          <button
            disabled={!selection.count}
            onClick={() => selection.clipboard("move")}
          >
            剪切
          </button>
        )}
        <button
          disabled={!selection.count}
          onClick={() => selection.clipboard("copy")}
        >
          复制项目
        </button>
        <button
          disabled={!selection.count}
          onClick={() => selection.act("group")}
        >
          新建文件夹并移入…
        </button>
        <button
          disabled={!selection.count}
          onClick={() => selection.act("delete")}
        >
          移入回收站
        </button>
      </Popup>
    </>
  );
  const toolbar = selection.mode && (
    <div className="batch-bar" role="toolbar" aria-label="批量操作">
      <span aria-live="polite">已选 {selection.count} 项</span>
      {!(phone && selection.ios) && tools}
      <button onClick={selection.exit}>取消</button>
    </div>
  );
  function rowProps(p: string) {
    return {
      "data-selected": selection.selected(p) || undefined,
      "data-cut": selection.cut(p) || undefined,
      draggable: !!entries && !selection.handheld && !commands.busy,
    };
  }
  function selectionButtonProps(p: string) {
    return {
      "aria-pressed": selection.mode ? selection.selected(p) : undefined,
      "aria-description": selection.inherited(p) ? "随上级文件夹" : undefined,
    };
  }
  function inheritedLabel(p: string) {
    return selection.inherited(p) && <span className="entry-status">随上级文件夹</span>;
  }
  const listTitle = browsingTags ? "标签" : tagged && !searching ? `搜索结果 · ${notes.length} 篇` : q ? "搜索结果" : starredOnly ? "加星" : folder === null ? "全部笔记" : entryName(folder);
  const emptyMessage = starredOnly
    ? "还没有加星的笔记。右键笔记或点击笔记右上角的星形按钮即可加星。"
    : "此处还没有笔记";
  const sidebar = (
    <AppShell.Navbar className="sidebar" aria-label="笔记库目录">
      {phone ? (
        <header className="phone-head">
          <button aria-label="返回笔记列表" onClick={() => setPane("list")}><PhoneIcon name="back" /></button>
          <h1>笔记库目录</h1>
        </header>
      ) : avatar}
      {vault}
      {!phone && <Button type="primary" icon={<PlusOutlined />} className="create-button" aria-label="新建笔记" aria-haspopup="dialog"
        disabled={busy || !entries} onClick={e => create(e.currentTarget)}>新建笔记</Button>}
      <div className="side-files">
        <button aria-label="全部笔记" className={"all-notes" + (!trash.active && !browsingTags && !origin && !starredOnly && folder === null ? " current" : "")}
          onClick={async () => { if (!allNotes || await allNotes()) pickFolder(null); }}>
          <AppstoreOutlined />全部笔记
        </button>
        <button aria-label="加星" className={"all-notes" + (starredOnly && !trash.active ? " current" : "")}
          aria-current={starredOnly && !trash.active ? "page" : undefined}
          onClick={async () => { if (!trash.active || !allNotes || await allNotes()) {if(onBrowse && !await onBrowse(""))return;reading?.navigate("");panes.browse(null, true);} }}>
          <StarOutlined />加星
        </button>
        <button aria-label="标签" className={"all-notes" + ((browsingTags || origin?.browsingTags) && !trash.active ? " current" : "")}
          aria-current={(browsingTags || origin?.browsingTags) && !trash.active ? "page" : undefined}
          disabled={!entries} onClick={async () => {
            if (trash.active && allNotes && !await allNotes()) return;
            if (onBrowse && !await onBrowse("")) return;
            reading?.navigate("");
            panes.browse(null);
            showTags(true);
          }}><TagsOutlined />标签</button>
        <FolderTree reading={reading} paths={paths} active={trash.active ? null : folder} select={pickFolder} />
        <button className={"sidebar-trash" + (trash.active ? " current" : "")} aria-current={trash.active ? "page" : undefined}
          disabled={trash.disabled} onClick={trash.open}><PhoneIcon name="trash" />回收站</button>
      </div>
      {phone && <div className="phone-library-actions">{listActions}</div>}
      {journal?.preferences.visible && <Suspense fallback={null}>
        <JournalCalendar {...journal} active={trash.active ? "" : active}
          disabled={busy || !journal.preferences.ready || !reading?.ready} />
      </Suspense>}
      {!phone && (
        <div className="layout-options" aria-label="面板布局">
          {[3, 2, 1].map((n) => (
            <button
              key={n}
              aria-label={["", "单栏布局", "双栏布局", "三栏布局"][n]}
              title={["", "单栏布局", "双栏布局", "三栏布局"][n]}
              aria-pressed={columns === n}
              onClick={() => {
                setColumns(n);
                setPane("doc");
              }}
            >
              <i data-cols={n} />
            </button>
          ))}
        </div>
      )}
    </AppShell.Navbar>
  );
  return (
    <EntryMenus
      fromTemplate={fromTemplate}
      selection={selection}
      share={share}
      paths={paths}
      phone={phone}
      stars={stars}
      reading={reading} io={busy ? undefined : entries}
      onChange={(src, dst) => {
        if (!src) pickFolder(dst);
        else if (folder !== null && folder.startsWith(src))
          pickFolder(dst ? dst + folder.slice(src.length) : parentFolder(src));
      }}
    >
      {!phone && columns < 3 && (
        <button className="restore-layout" onClick={() => columns === 1 ? panes.toggleFocus() : setColumns(3)}>
          {columns === 1 ? "退出专注" : "展开目录"}
        </button>
      )}
      {!phone && (
        <nav className="mobile-bar" aria-label="工作区面板">
          {(
            [
              ["nav", "目录"],
              ["list", "列表"],
              ["doc", "正文"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              aria-pressed={pane === key}
              onClick={() => setPane(key)}
            >
              {label}
            </button>
          ))}
        </nav>
      )}
      {phone && pane === "list" && !selection.mode && (
        <nav className="phone-tabs" aria-label="笔记库导航">
          <button
            aria-current={!trash.active && !browsingTags && !origin && !starredOnly && folder === null ? "page" : undefined}
            onClick={async () => {if(!allNotes || await allNotes()) pickFolder(null);}}
          >
            <PhoneIcon name="notes" />
            笔记
          </button>
          <button
            className="phone-new"
            aria-label="新建"
            aria-haspopup="dialog"
            onClick={e => create(e.currentTarget)}
            disabled={busy || !entries}
          >
            <i>
              <PhoneIcon name="new" />
            </i>
            新建
          </button>
          <button
            aria-current={folder !== null ? "page" : undefined}
            onClick={() => pickFolder("")}
          >
            <PhoneIcon name="folder" />
            文件夹
          </button>
        </nav>
      )}
      {phone && selection.ios && selection.mode && pane === 'list' && <nav className="phone-tabs batch-phone-actions" aria-label="所选项目操作">{tools}</nav>}
      {options && <PhoneSheet title="列表更多" close={() => showOptions(false)}>{listMenuItems}</PhoneSheet>}
      {commands.feedback}
      {commands.modal}
      {selection.box && <div aria-hidden="true" className="entry-marquee" style={selection.box}/>}
      {tablet ? (
        <dialog ref={drawer} className="directory-drawer" aria-label="笔记库目录" onCancel={() => setPane("list")}>
          <button type="button" onClick={() => setPane("list")}>关闭目录</button>
          {sidebar}
        </dialog>
      ) : sidebar}
      <section className="note-list-pane" aria-label="笔记列表">
        {phone && !selection.mode && (
          <header className="phone-head phone-library-head">
            {avatar}
            {!trash.active && folder && (
              <button
                aria-label="上一级目录"
                onClick={() => pickFolder(parentFolder(folder))}
              >
                <PhoneIcon name="back" />
              </button>
            )}
            <h1>
              {trash.active ? "回收站" : listTitle}
            </h1>
            {!trash.active && !browsingTags && selectTrigger}
            <button aria-label="打开笔记库目录" onClick={() => setPane("nav")}>
              <PhoneIcon name="folder" />
            </button>
            {!trash.active && !browsingTags && listMenu}
          </header>
        )}
        {(browsingTags || tagged) && !trash.active && !reading?.ready && reading?.error &&
          <p role="alert">无法读取标签，请检查连接后重试 <Button onClick={() => reading.refresh(true)}>重试</Button></p>}
        <TagBrowser key={scope} visible={browsingTags && !trash.active && !!library} title={!phone} choose={name => panes.viewTag(name, true)}
          drawer={tablet && <button aria-label="打开目录" onClick={() => setPane("nav")}><PhoneIcon name="folder" /></button>} />
        {trash.active ? <>
          {!phone && <div className="list-title trash-list-title">
            {tablet && <button aria-label="打开目录" onClick={() => setPane("nav")}><PhoneIcon name="folder" /></button>}
            <h1>回收站</h1>
          </div>}
          {trash.list}
        </> : browsingTags ? null : <>
        {origin && <div className="tag-return"><Button type="text" aria-label={origin.browsingTags ? "返回标签" : "返回"} onClick={panes.returnFromTag}>
          ‹ {origin.browsingTags ? "标签" : "返回"}</Button></div>}
        <div className={phone && selection.mode ? "list-search batch-phone-search" : "list-search"}>
          {tablet && <button aria-label="打开目录" onClick={() => setPane("nav")}><PhoneIcon name="folder" /></button>}
          <SearchField input={input} query={query} change={value => { if (value || !panes.returnFromTag()) search(value); }} folder={folder} currentOnly={currentOnly} setCurrentOnly={setCurrentOnly} starredOnly={starredOnly} history={history}/>
          <button
            title={reverse ? "切换为名称升序" : "切换为名称降序"}
            aria-label="切换排序"
            aria-pressed={reverse}
            onClick={() => sort(!reverse)}
          >
            {phone ? <PhoneIcon name="sort" /> : "⇅"}
          </button>
          {selection.mode && listMenu}
        </div>
        {!phone && !selection.mode && (
          <div className="list-title">
            {folder !== null && !q && (
              <button
                aria-label="上一级目录"
                onClick={() =>
                  pickFolder(folder ? folder.replace(/[^/]+\/$/, "") : null)
                }
              >
                ‹
              </button>
            )}
            <strong>{listTitle}</strong><div className="batch-list-menu">{selectTrigger}{listMenu}</div>
          </div>
        )}
        {!q && folder && reading?.blocker(folder) ? <ReadingGate key={reading.blocker(folder)!.path} path={reading.blocker(folder)!.path} reading={reading}/> : <>
        {toolbar}
        {selection.dragLabel && <span className="batch-drag-label" role="status">{selection.dragLabel}</span>}
        {tagged && <small className="tag-status" role="status">
          {starredOnly ? "加星" : currentOnly && folder ? folder.slice(0,-1) : "全部笔记"} · {searching ? "尚未完成" : notes.length + " 篇"}
        </small>}
        {q && (!tagged || library) && result?.query!==q && <small role="status">{tagged ? "正在整理标签…" : "正在搜索…"}</small>}
        {tagged && result?.error && <p role="alert">{result.error} <Button onClick={() => { setResult(undefined); retry(n => n + 1); }}>重试</Button></p>}
        <div ref={selection.list} onPointerDown={selection.marquee} data-virtual={destination===null || undefined}
          className="list-scroll"
          data-library-path={folder || ""}
          data-library-background
          tabIndex={0}
        >
          {phone && pane === "list" && !selection.mode && !busy && !commands.busy && !options &&
            <QuickSearchPull key={folder} />}
          {directories.map(([dir, count]) => (
            <div className="entry-row" key={dir} data-library-path={dir} {...rowProps(dir)}>
              {selection.checkbox(dir)}
              <button className="entry" {...selectionButtonProps(dir)} onClick={e => selection.click(dir,e,()=>{history.remember(query);pickFolder(dir);})}>
                <span>
                  <i className="folder-icon" />
                  <MatchText text={entryName(dir)} term={term}/>
                  {reading?.rules.some(r => r.path === dir) && <LockMark/>}
                  {inheritedLabel(dir)}
                </span>
                <small>{reading?.blocker(dir) ? "已锁定" : `${count} 篇笔记`}</small>
              </button>
              {entries && <EntryMore name={dir} />}
            </div>
          ))}
          {notes.map((path) => (
            <div className="entry-row" key={path} data-library-path={path} {...rowProps(path)}>
              {selection.checkbox(path)}
              <button
                className={"entry" + (active === path ? " current" : "")}
                {...selectionButtonProps(path)}
                aria-label={path.split("/").at(-1)}
                title={path}
                disabled={busy}
                aria-current={active === path ? "page" : undefined}
                onClick={e => selection.click(path,e,()=>{history.remember(query);open(path);})}
              >
                <span>
                  <i className="file-icon" aria-hidden="true">
                    {path.split(".").at(-1)?.slice(0, 1).toUpperCase()}
                  </i>
                  <MatchText text={entryName(path)} term={term}/>
                  {reading?.rules.some(r => r.path === path) && <LockMark/>}
                  {selection.mode && active === path && <span className="entry-status">阅读中</span>}
                  {inheritedLabel(path)}
                </span>
                {tagged ? (
                  <small title={path}>{parentFolder(path).slice(0,-1) || libraryTitle} · {result?.hits.get(path)?.map(tag => "#" + tag).join(" ")}</small>
                ) : phone ? (
                  (q || folder === null) &&
                  parentFolder(path) && (
                    <small><MatchText text={parentFolder(path).slice(0,-1)} term={term}/></small>
                  )
                ) : (
                  <small>
                    {dates?.get(path)?.slice(0, 10).replaceAll("-", ".") ||
                      libraryTitle}
                    {sizes?.get(path) !== undefined && `　${formatSize(sizes.get(path)!)}`}
                    {(q || folder === null) && path.includes("/")
                      ? <> · <MatchText text={parentFolder(path).slice(0,-1)} term={term}/></>
                      : ""}
                  </small>
                )}
              </button>
              {entries && <EntryMore name={path} />}
            </div>
          ))}
          {!notes.length && !directories.length && !(tagged && searching) && (
            <p className="list-empty">
              {q ? (result?.query !== q ? "正在搜索…" : result.error || "没有匹配的笔记") : emptyMessage}
            </p>
          )}
        </div>
        <footer>
          总共 {directories.length + notes.length} 项{!phone && listActions}
        </footer></>}</>}
      </section>
    </EntryMenus>
  );
}
function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function EntryMore({ name }: { name: string }) {
  return (
    <button
      type="button"
      className="entry-more"
      aria-haspopup="menu"
      aria-label={(name.split("/").filter(Boolean).at(-1) || name) + " 的操作"}
    >
      •••
    </button>
  );
}
