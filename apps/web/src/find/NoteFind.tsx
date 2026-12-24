import { useQuickNavigation } from "../QuickSearchDialog";
import { parseMarkdown } from "../markdown/document";
import { visit } from "unist-util-visit";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import { Button, Flex, Input, Tooltip, Typography, type InputRef } from "antd";
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CloseOutlined,
  FileSearchOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { FindBinding } from "./binding";
import { Matches, type FindSurface, type Paint } from "./matches";
import "./noteFind.css";

const Controls = createContext<{
  ready: boolean;
  open(menu?: boolean): void;
  bar: React.ReactNode;
} | null>(null);
export function useOpenNoteFind() {
  const controls = useContext(Controls);
  return controls?.ready ? controls.open : undefined;
}
export function FindMenuItem() {
  const controls = useContext(Controls);
  return (
    controls && (
      <button disabled={!controls.ready} onClick={() => controls.open(true)}>
        在笔记内查找
      </button>
    )
  );
}
export function NoteFindBar() {
  return useContext(Controls)?.bar;
}

function headingIndex(matches: Matches, surface: FindSurface) {
  for (const field of matches.fields.values()) {
    if (field.heading) return field.chunks[0].first;
    if (!surface.sourceText) continue;
    // In source mode an entire Markdown document is a single find field.
    let first: number | undefined;
    visit(parseMarkdown(field.text), "heading", node => {
      if (first !== undefined || !node.position) return;
      first = matches.within(field.key, node.position.start.offset, node.position.end.offset).next().value?.index;
    });
    if (first !== undefined) return first;
  }
  return 0;
}

export function FindDocument({
  children,
  enabled = true,
  path,
  ...props
}: ComponentProps<"article"> & { enabled?: boolean; path: string }) {
  const article = useRef<HTMLElement>(null),
    input = useRef<InputRef>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const [surface, setSurface] = useState<FindSurface | null>(null);
  const [shown, show] = useState(false),
    [term, setTerm] = useState(""),
    [all, setAll] = useState(false);
  const openingSelection = useRef<{ surface: FindSurface; key: string; from: number } | null>(null);
  const [revision, revise] = useState(0),
    [index, setIndex] = useState(0);
  const [result, setResult] = useState<{ matches: Matches; surface: FindSurface; revision: number }>();
  const navigation = useQuickNavigation();
  const quick = useRef<{ heading: boolean } | null>(null);
  const [fromSearch, setFromSearch] = useState(false);
  const ready = navigation?.ready;
  useLayoutEffect(() => {
    if (enabled) ready?.(path);
  }, [enabled, path, ready]);
  useLayoutEffect(() => {
    const target = navigation?.target;
    if (!target || !enabled || !surface || target.path !== path) return;
    openingSelection.current = null;
    quick.current = target;
    setFromSearch(true);
    setTerm(target.term);
    setIndex(0);
    setAll(false);
    show(true);
    revise(n => n + 1);
    navigation.consume();
    input.current?.focus({cursor:"all"});
  }, [navigation, enabled, surface, path]);
  const searching = useRef(false);
  searching.current = shown && !!term;
  const binding = useMemo(
    () => ({
      attach(next: FindSurface) {
        setSurface(next);
        return () => {
          next.paint(null, false);
          setSurface((value) => (value === next ? null : value));
        };
      },
      changed() {
        if (searching.current) revise((n) => n + 1);
      },
    }),
    [],
  );
  const matches =
    shown && result?.surface === surface && result?.revision === revision && result.matches.term === term
      ? result.matches
      : undefined;
  const current = useMemo(() => matches?.at(index), [matches, index]);
  const last = useRef<{ state: Paint; surface: FindSurface } | null>(null);
  useEffect(() => {
    if (!shown || !term || !surface || surface.message) {
      openingSelection.current = null;
      setResult(undefined);
      return;
    }
    const controller = new AbortController();
    void Matches.scan(surface.fields(), term, controller.signal).then((found) => {
      if (!found || controller.signal.aborted) return;
      const previous = last.current;
      const sameContent = previous?.surface === surface && previous.state.matches.term === term;
      const start = openingSelection.current;
      openingSelection.current = null;
      if (quick.current) {
        setIndex(quick.current.heading ? headingIndex(found, surface) : 0);
        quick.current = null;
        last.current = null;
      } else if (sameContent && found.total) {
        setIndex(found.afterEdit(previous.state.matches, previous.state.current));
      } else {
        setIndex(start?.surface === surface ? found.indexAt(start.key, start.from) ?? 0 : 0);
      }
      setResult({ matches: found, surface, revision });
    });
    return () => controller.abort();
  }, [shown, term, surface, revision]);
  useLayoutEffect(() => {
    if (matches && current && surface) {
      const previous = last.current;
      const state = { matches, current, all };
      // Editing in place should keep the caret in view. Navigation and new queries reveal the hit.
      const reveal =
        previous?.surface !== surface ||
        previous.state.matches.term !== term ||
        (previous.state.matches === matches && previous.state.current.index !== index) ||
        (previous.state.matches !== matches &&
          article.current?.contains(document.activeElement) === false);
      surface.paint(state, reveal);
      last.current = { state, surface };
    } else if (
      !shown ||
      !term ||
      matches ||
      last.current?.surface !== surface ||
      last.current.state.matches.term !== term
    ) {
      surface?.paint(null, false);
      if (!term || !shown || matches?.total === 0) last.current = null;
    }
  }, [surface, matches, current, index, all, shown, term]);
  function open(menu = false) {
    if (!enabled || !surface) return;
    if (shown) {
      input.current?.focus({ cursor: "all" });
      return;
    }
    returnTo.current = menu
      ? (article.current?.querySelector('button[aria-label="更多操作"]') ?? null)
      : (document.activeElement as HTMLElement);
    const selection = window.getSelection();
    const selected =
      surface.selection?.() ??
      (selection?.anchorNode &&
      article.current?.querySelector(".note-workspace")?.contains(selection.anchorNode)
        ? selection.toString()
        : "");
    const text = typeof selected === "string" ? selected : selected.text;
    openingSelection.current = typeof selected === "string" ? null : { surface, key: selected.key, from: selected.from };
    setTerm(text && !/[\r\n]/.test(text) ? text : "");
    show(true);
  }
  useLayoutEffect(() => {
    if (shown) input.current?.focus({ cursor: "all" });
  }, [shown]);
  useLayoutEffect(() => {
    const viewport = window.visualViewport,
      root = article.current;
    if (!shown || !viewport || !root || !matchMedia("(pointer: coarse)").matches) return;
    // iOS keeps the layout viewport behind the keyboard. Give the note its
    // actual visible height so even the last line can scroll above the IME.
    let frame = 0;
    function fit() {
      const height = viewport!.offsetTop + viewport!.height - root!.getBoundingClientRect().top;
      root!.style.maxHeight = `${Math.max(0, height)}px`;
    }
    function resized() {
      fit();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const active = last.current;
        if (active) active.surface.paint(active.state, true);
      });
    }
    fit();
    viewport.addEventListener("resize", resized);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", resized);
      viewport.removeEventListener("scroll", fit);
      cancelAnimationFrame(frame);
      root.style.removeProperty("max-height");
    };
  }, [shown]);
  function close() {
    if (current && surface) surface.finish(current);
    else
      (returnTo.current?.isConnected
        ? returnTo.current
        : article.current?.querySelector<HTMLElement>('button[aria-label="更多操作"]')
      )?.focus({ preventScroll: true });
    show(false);
    setFromSearch(false);
    quick.current = null;
    setTerm("");
    setAll(false);
    setIndex(0);
  }
  function step(delta: number) {
    if (matches?.total) setIndex((i) => (i + delta + matches.total) % matches.total);
  }
  const commands = useRef({ open, close, shown, enabled });
  commands.current = { open, close, shown, enabled };
  useLayoutEffect(() => {
    function key(e: KeyboardEvent) {
      const shortcut =
        (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "f";
      if (!shortcut && !(commands.current.shown && e.key === "Escape")) return;
      const root = article.current;
      if (
        !root ||
        !commands.current.enabled ||
        !root.getClientRects().length ||
        e.defaultPrevented ||
          (e.key === "Escape" && e.target instanceof Element && !!e.target.closest(".mind-settings, .native-mind:has(.mind-settings) .mind-tools")) ||
        e.isComposing ||
        e.keyCode === 229
      )
        return;
      if (
        document.querySelector('dialog[open], .ant-modal-wrap:not([style*="display: none"])') ||
        (CSS.supports("selector(:popover-open)") && document.querySelector(":popover-open"))
      )
        return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (
        target &&
        !root.contains(target) &&
        target.closest("input,textarea,[contenteditable=true],[role=dialog],.assistant-panel")
      )
        return;
      if (shortcut) {
        if (!surface) return;
        e.preventDefault();
        e.stopPropagation();
        commands.current.open();
      } else if (commands.current.shown && e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        commands.current.close();
      }
    }
    function back(e: Event) {
      if (commands.current.shown) {
        e.preventDefault();
        commands.current.close();
      }
    }
    window.addEventListener("keydown", key, true);
    window.addEventListener("wenote-find-back", back);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("wenote-find-back", back);
    };
  }, [surface]);
  const label =
    surface?.message ||
    (!term ? "" : !matches ? "正在查找…" : !current ? (fromSearch ? "当前视图未找到这段文字" : "无匹配") : `${index + 1}/${matches.total}`);
  const hover = matchMedia("(hover: hover)").matches;
  const multiple = (matches?.total ?? 0) > 1;
  const bar = shown && (
    <Flex
      role="search"
      aria-label="笔记内查找"
      className="note-find-bar"
      align="center"
      gap="small"
      wrap
    >
      <Flex className="note-find-query" align="center" gap="small">
        <Input
          ref={input}
          aria-label="查找内容"
          placeholder="查找…"
          prefix={<SearchOutlined />}
          value={term}
          onChange={(e) => {
            openingSelection.current = null;
            quick.current = null;
            setFromSearch(false);
            setTerm(e.target.value);
            if (!e.target.value) setAll(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing && e.nativeEvent.keyCode !== 229) {
              e.preventDefault();
              step(e.shiftKey ? -1 : 1);
            }
          }}
        />
        <Typography.Text
          type="secondary"
          role="status"
          aria-live="polite"
          aria-atomic="true"
          aria-label={current && matches ? `第 ${index + 1} 处，共 ${matches.total} 处` : undefined}
        >
          {label}
        </Typography.Text>
      </Flex>
      <Flex
        gap={2}
        onMouseDown={(e) => {
          if (document.activeElement === input.current?.input) e.preventDefault();
        }}
      >
        <Tooltip trigger={hover ? ["hover", "focus"] : []} title="上一处（Shift+Enter）">
          <Button
            type="text"
            aria-label="上一处"
            disabled={!multiple}
            icon={<ArrowUpOutlined />}
            onClick={() => step(-1)}
          />
        </Tooltip>
        <Tooltip trigger={hover ? ["hover", "focus"] : []} title="下一处（Enter）">
          <Button
            type="text"
            aria-label="下一处"
            disabled={!multiple}
            icon={<ArrowDownOutlined />}
            onClick={() => step(1)}
          />
        </Tooltip>
        <Tooltip trigger={hover ? ["hover", "focus"] : []} title="查找全部">
          <Button
            type="dashed"
            aria-label="查找全部"
            aria-pressed={all}
            disabled={!term || !!surface?.message}
            color={all ? "primary" : undefined}
            variant="dashed"
            icon={<FileSearchOutlined />}
            onClick={() => setAll((value) => !value)}
          />
        </Tooltip>
        <Tooltip trigger={hover ? ["hover", "focus"] : []} title="关闭查找（Esc）">
          <Button type="text" aria-label="关闭查找" icon={<CloseOutlined />} onClick={close} />
        </Tooltip>
      </Flex>
    </Flex>
  );
  return (
    <FindBinding.Provider value={binding}>
      <Controls.Provider value={{ ready: enabled && !!surface, open, bar }}>
        <article {...props} ref={article}>
          {children}
        </article>
      </Controls.Provider>
    </FindBinding.Provider>
  );
}
