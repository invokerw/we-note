import {
  createContext,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { Button, Input, Modal, theme, type InputRef } from "antd";
import {
  CloseOutlined,
  FileTextOutlined,
  LockOutlined,
  NumberOutlined,
  SearchOutlined,
  StarFilled,
} from "@ant-design/icons";
import { entryName, parentFolder } from "./entryPaths";
import type { EntryIO } from "./libraryEntries";
import type { Reading } from "./ReadingPassword";
import type { NoteStars } from "./StarredNotes";
import { MatchText } from "./LibrarySearch";
import { useTags } from "./TagLibrary";
import type { QuickFile, QuickRow, QuickSource } from "./quickSearch";
import { pageSize, useQuickResults } from "./useQuickResults";
import "./quickSearch.css";

type Target = { path: string; term: string; heading: boolean };
const Navigation = createContext<{
  open?: (source?: "pull") => void;
  ready(path: string): void;
  target?: Target;
  consume(): void;
} | null>(null);
export const useQuickNavigation = () => useContext(Navigation);
export function quickSearchBlocked(target: EventTarget | null) {
  return Boolean(
    document.querySelector('dialog[open],.ant-modal-wrap:not([style*="display: none"]),.mind-settings') ||
    (target instanceof Element && target.closest("[role=dialog],input[type=password],[inert]")) ||
    (CSS.supports("selector(:popover-open)") && document.querySelector(":popover-open")),
  );
}
export function QuickMenuItem({ phone, close }: { phone?: boolean; close?: () => void }) {
  const open = useQuickNavigation()?.open;
  return open ? (
    <button
      aria-label="快捷搜索"
      onClick={() => {
        close?.();
        open();
      }}
    >
      快捷搜索{!phone && <kbd>{/Mac/.test(navigator.platform) ? "⌘P" : "Ctrl+P"}</kbd>}
    </button>
  ) : null;
}

type Workspace = {
  paths: string[];
  entries: EntryIO;
  reading: Reading;
  stars: NoteStars;
  active: string;
  name: string;
  disabled: boolean;
  select(file: QuickFile): Promise<boolean>;
  children: ReactNode;
};

// Keep navigation state in this window. Loading a result, not highlighting it,
// is what makes it eligible for the recent list.
export function QuickSearch({
  paths,
  entries,
  reading,
  stars,
  active,
  name,
  disabled,
  select,
  children,
}: Workspace) {
  const library = useTags();
  const scope = library?.scope;
  const [shown, show] = useState<string>();
  const [target, jump] = useState<Target>();
  const history = useMemo(() => ({ recent: [] as string[] }), [entries.batchScope]);
  const restore = useRef<() => void>(() => {});
  const input = useRef<InputRef>(null);
  const visible = !!library && shown === scope;
  const identity = (path: string) => entries.identities?.[path] ?? path;
  const latest = useRef(identity);
  latest.current = identity;
  const ready = useCallback(
    (path: string) => {
      const id = latest.current(path);
      history.recent = [id, ...history.recent.filter((item) => item !== id)].slice(0, 32);
    },
    [history],
  );
  const consume = useCallback(() => jump(undefined), []);
  useLayoutEffect(() => {
    if (!visible) show(undefined);
    if (target && (!library || target.path !== active || reading.blocker(active))) consume();
  }, [visible, target, scope, active]);
  const open = useCallback(
    (source?: "pull") => {
      if (visible) {
        input.current?.focus({ cursor: "all" });
        return;
      }
      const focused = document.activeElement as HTMLElement | null;
      const el = focused?.closest(".popup")?.querySelector<HTMLElement>("button[aria-expanded]") ?? focused;
      const selection = window.getSelection();
      const range =
        selection?.rangeCount && el?.isContentEditable ? selection.getRangeAt(0).cloneRange() : null;
      restore.current = () => {
        if (!el?.isConnected || document.querySelector(".quick-panel")) return;
        el.focus({ preventScroll: true });
        if (range?.startContainer.isConnected && el.contains(range.startContainer)) {
          selection?.removeAllRanges();
          selection?.addRange(range);
        }
      };
      if (source === "pull") {
        // Keep focus inside touchend. Waiting for the modal animation loses WebKit's user activation.
        flushSync(() => show(scope));
        input.current?.focus({ preventScroll: true });
      } else show(scope);
    },
    [scope, visible],
  );
  const enabled = !!library && !disabled;
  useLayoutEffect(() => {
    if (!enabled && !visible) return;
    function key(e: KeyboardEvent) {
      if (
        !(e.ctrlKey || e.metaKey) ||
        e.altKey ||
        e.shiftKey ||
        e.key.toLowerCase() !== "p" ||
        e.isComposing ||
        e.keyCode === 229 ||
        e.defaultPrevented
      )
        return;
      if (visible ? document.querySelector("dialog[open]") : quickSearchBlocked(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      open();
    }
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [enabled, visible, open]);
  const navigation = useMemo(
    () => ({ ready, consume, target, open: enabled ? open : undefined }),
    [ready, consume, target, enabled, open],
  );
  const files = useMemo(
    () =>
      visible
        ? paths
            .filter((path) => !path.endsWith("/"))
            .map((path) => ({
              path,
              id: identity(path),
              version: entries.revisions[path],
              locked: !!reading.blocker(path),
              star: stars.has(path),
            }))
        : [],
    [visible, paths, entries, stars, reading],
  );
  return (
    <Navigation.Provider value={navigation}>
      {children}
      {visible && (
        <Palette
          name={name}
          files={files}
          current={active}
          recent={history.recent}
          source={library.source.quick}
          input={input}
          cancel={() => {
            show(undefined);
            requestAnimationFrame(() => restore.current());
          }}
          choose={async (row, term) => {
            if (!(await select(row.file))) return false;
            show(undefined);
            if (row.kind === "body" || row.kind === "heading")
              jump({ path: row.file.path, term, heading: row.kind === "heading" });
            else if (row.file.path === active) requestAnimationFrame(() => restore.current());
            return true;
          }}
        />
      )}
    </Navigation.Provider>
  );
}

const changed = "笔记已变化，请重新选择";
type Props = {
  name: string;
  files: QuickFile[];
  current: string;
  recent: string[];
  source: QuickSource;
  input: React.RefObject<InputRef | null>;
  cancel(): void;
  choose(row: QuickRow, term: string): Promise<boolean>;
};
function Palette({ name, files, current, recent, source, input, cancel, choose }: Props) {
  const { token } = theme.useToken();
  const list = useId();
  const [raw, edit] = useState(""),
    [text, search] = useState("");
  const [content, only] = useState(false);
  const [limit, more] = useState(pageSize);
  const [selected, pick] = useState<string>();
  const [message, tell] = useState("");
  const composing = useRef(false),
    opening = useRef(false);
  const results = useRef<HTMLDivElement>(null);
  const { query, empty, rows, choices, pending, failed, snippets, previewFailed, retry } = useQuickResults({
    text,
    files,
    current,
    recent,
    source,
    content,
    limit,
  });
  const count = choices?.length ?? rows.length;
  // A replaced or moved note must be chosen again, even at the same list position.
  const idAt = (i: number) =>
    choices ? choices[i].key : JSON.stringify([rows[i].file.id, rows[i].file.path, rows[i].file.version]);
  const index =
    selected === undefined ? (count ? 0 : -1) : (choices ?? rows).findIndex((_, i) => idAt(i) === selected);
  const missing = !!selected && index < 0 && !pending && !failed;
  const shown = rows.slice(0, limit);
  const rendered = index >= 0 && index < limit;
  useLayoutEffect(() => {
    if (index >= 0 && selected === undefined) pick(idAt(index));
    if (index >= limit) more(Math.ceil((index + 1) / pageSize) * pageSize);
    if (rendered) document.getElementById(list + "-" + index)?.scrollIntoView({ block: "nearest" });
  }, [index, selected, rendered]);
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    const wrap = results.current?.closest<HTMLElement>(".quick-wrap");
    function fit() {
      if (!wrap || !viewport) return;
      wrap.style.height = viewport.height + "px";
      wrap.style.top = viewport.offsetTop + "px";
      wrap.style.setProperty("--quick-height", Math.min(590, viewport.height - 32) + "px");
      wrap.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" });
    }
    function back(e: Event) {
      if (!document.querySelector("dialog[open]")) {
        e.preventDefault();
        if (!opening.current) cancel();
      }
    }
    fit();
    viewport?.addEventListener("resize", fit);
    viewport?.addEventListener("scroll", fit);
    window.addEventListener("wenote-quick-back", back);
    return () => {
      viewport?.removeEventListener("resize", fit);
      viewport?.removeEventListener("scroll", fit);
      window.removeEventListener("wenote-quick-back", back);
    };
  }, []);
  function reset() {
    pick(undefined);
    more(pageSize);
    tell("");
    if (results.current) results.current.scrollTop = 0;
  }
  function update(value: string) {
    edit(value);
    if (!composing.current) {
      search(value);
      reset();
    }
  }
  async function confirm(i: number) {
    if (i < 0 || opening.current || composing.current) return;
    const choice = choices?.[i];
    if (choice && query.candidate) {
      update(text.slice(0, query.candidate.from) + "#" + choice.name + " ");
      input.current?.focus();
      return;
    }
    const row = rows[i];
    if (!row) return;
    opening.current = true;
    pick(idAt(i));
    tell("");
    try {
      if (!(await choose(row, query.q))) input.current?.focus();
    } catch (e) {
      tell(e instanceof Error && e.message === changed ? changed : "未能打开笔记，请重试");
      input.current?.focus();
    } finally {
      opening.current = false;
    }
  }
  function statusText() {
    if (message) return message;
    if (missing) return changed;
    if (failed) return "标签和正文搜索未完成";
    if (previewFailed) return "部分正文片段未能读取";
    if (pending) return "正在搜索内容…";
    if (count) return "";
    if (empty) return "输入笔记名、#标签或文件内容";
    return choices ? "没有匹配的标签" : "没有匹配的笔记";
  }
  const status = statusText();
  const item = (i: number) => ({
    id: list + "-" + i,
    role: "option",
    "aria-selected": index === i,
    "aria-posinset": i + 1,
    "aria-setsize": count,
    onMouseDown: (e: React.MouseEvent) => e.preventDefault(),
    onClick: () => void confirm(i),
  });
  return (
    <Modal
      open
      centered
      width={640}
      className="quick-dialog"
      wrapClassName="quick-wrap"
      footer={null}
      closable={false}
      keyboard={false}
      focusable={{ focusTriggerAfterClose: false }}
      transitionName=""
      maskTransitionName=""
      title={<span>快捷搜索</span>}
      onCancel={() => {
        if (!opening.current) cancel();
      }}
      afterOpenChange={(shown) => {
        if (shown) input.current?.focus();
      }}
      styles={{ header: { margin: 0 }, body: { flex: 1, minHeight: 0 } }}
    >
      <div
        className="quick-panel"
        style={
          {
            "--quick-accent": token.colorPrimary,
            "--quick-selected": token.colorPrimaryBg,
            "--quick-line": token.colorBorderSecondary,
            "--quick-muted": token.colorTextSecondary,
          } as React.CSSProperties
        }
        onKeyDown={(e) => {
          if (e.key === "Tab") return;
          e.stopPropagation();
          if (composing.current || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
          if (e.key === "Escape") {
            e.preventDefault();
            if (!opening.current) cancel();
            return;
          }
          if ((e.ctrlKey || e.metaKey) && ["s", "f"].includes(e.key.toLowerCase())) e.preventDefault();
          if (e.target !== input.current?.input || opening.current) return;
          if (e.key === "Enter") {
            e.preventDefault();
            void confirm(index);
          }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (count) {
              const next =
                index < 0 ? 0 : Math.min(count - 1, Math.max(0, index + (e.key === "ArrowDown" ? 1 : -1)));
              pick(idAt(next));
              tell("");
            }
          }
        }}
      >
        <div className="quick-context">
          <span title={name}>当前库 · {name}</span>
          <Button
            type="text"
            aria-label="关闭快捷搜索"
            icon={<CloseOutlined />}
            onClick={() => {
              if (!opening.current) cancel();
            }}
          />
        </div>
        <div className="quick-query">
          <Input
            autoFocus
            ref={input}
            role="combobox"
            aria-label="快捷搜索"
            autoComplete="off"
            spellCheck={false}
            aria-expanded
            aria-autocomplete="list"
            aria-controls={list}
            aria-activedescendant={rendered ? list + "-" + index : undefined}
            prefix={<SearchOutlined />}
            placeholder="笔记名、#标签或文件内容"
            value={raw}
            onCompositionStart={() => {
              composing.current = true;
            }}
            onCompositionEnd={(e) => {
              composing.current = false;
              update(e.currentTarget.value);
            }}
            onChange={(e) => update(e.target.value)}
          />
          <Button
            aria-label="只搜内容"
            aria-pressed={content}
            disabled={!query.q}
            type={content ? "primary" : "default"}
            onClick={() => {
              only(!content);
              reset();
              input.current?.focus();
            }}
          >
            只搜内容
          </Button>
        </div>
        <div
          className="quick-results"
          ref={results}
          id={list}
          role="listbox"
          aria-label="快捷搜索结果"
          aria-busy={pending}
          onScroll={(e) => {
            const el = e.currentTarget;
            if (limit < count && el.scrollTop + el.clientHeight >= el.scrollHeight - 60)
              more(limit + pageSize);
          }}
        >
          {choices?.map((tag, i) => (
            <div key={tag.key} {...item(i)}>
              <NumberOutlined />
              <span>
                补全 #<MatchText text={tag.name} term={query.candidate?.term ?? ""} />
              </span>
              <small>{tag.count} 篇</small>
            </div>
          ))}
          {shown.map(({ file, kind, label }, i) => {
            const dir = parentFolder(file.path).slice(0, -1) || "根目录";
            const excerpt = kind === "body" ? snippets?.get(file.id) : undefined;
            // The file name and directory are rendered separately, even when
            // the matching span crosses their separating slash.
            const start = file.path.toLowerCase().indexOf(query.q.toLowerCase());
            const cut = file.path.lastIndexOf("/") - start;
            const across = kind === "path" && cut >= 0 && cut < query.q.length;

            return (
              <div key={file.id} {...item(i)} data-path={file.path} title={file.path}>
                {file.locked ? <LockOutlined aria-label="已锁定" /> : <FileTextOutlined />}
                <div className="quick-summary">
                  <div className="quick-line">
                    <strong>
                      <MatchText
                        text={entryName(file.path)}
                        term={across ? query.q.slice(cut + 1) : query.q}
                      />
                    </strong>
                    {file.star && <StarFilled aria-label="加星" />}
                    {file.path === current && <small>当前</small>}
                    <span className="quick-dir">
                      <bdi>
                        <MatchText text={dir} term={across ? query.q.slice(0, cut) : query.q} />
                      </bdi>
                    </span>
                  </div>
                  {excerpt && (
                    <div className="quick-excerpt">
                      <MatchText text={excerpt} term={query.q} />
                    </div>
                  )}
                </div>
                <small className="quick-reason" title={label}>
                  <MatchText
                    text={label}
                    term={kind === "tag" ? query.q || label : kind === "heading" ? query.q : ""}
                  />
                </small>
              </div>
            );
          })}
        </div>
        <div className={"quick-status" + (!count ? " empty" : "")} role="status" aria-live="polite">
          {!status && rows[index] && (
            <span className="quick-location" title={rows[index].file.path}>
              {rows[index].file.path}
            </span>
          )}
          <span>{status || `${count} ${choices ? "个标签" : "篇笔记"}`}</span>
          {(failed || previewFailed) && (
            <Button type="link" onClick={retry}>
              重试
            </Button>
          )}
        </div>
        <div className="quick-hints">
          <span>↑ ↓ 选择</span>
          <span>Enter {choices ? "补全" : "打开"}</span>
          <span># 筛选标签</span>
          <span>Esc 关闭</span>
        </div>
      </div>
    </Modal>
  );
}
