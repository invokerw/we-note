import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type KeyboardEvent,
  type PointerEvent,
  type DragEvent,
} from "react";
import { containsEntry, entryName, isFolder, parentFolder } from "./entryPaths";
import { siblingRange } from "./workspaceTree";
import { roots, snapshot, type Source } from "./batchEntries";
import type { EntryIO } from "./libraryEntries";
import { useBatchCommands } from "./useBatchCommands";
import type { Action } from "./BatchDialog";

const mime = "application/x-wenote-library-selection";
const rowAt = (el: EventTarget | null) =>
  el instanceof Element ? el.closest<HTMLElement>("[data-library-path]") : null;
function fileKeyTarget(target: EventTarget | null) {
  return (
    target instanceof Element &&
    !!target.closest(".tree-pane") &&
    !target.closest(
      "input:not([type=checkbox]),textarea,select,[contenteditable]:not([contenteditable=false]),dialog,[role=menu],.popup-list",
    ) &&
    !document.querySelector("dialog[open],.entry-menu")
  );
}
export function useEntrySelection({
  io: adapter,
  disabled,
  paths,
  rows,
  selectable,
  filtered,
  scope,
  folder,
  loading,
  phone,
  browse,
  chooseLevel,
}: {
  io?: EntryIO;
  disabled: boolean;
  paths: string[];
  rows: string[];
  selectable: string[];
  filtered: boolean;
  scope: string;
  folder: string | null;
  loading: boolean;
  phone: boolean;
  browse: (p: string) => void;
  chooseLevel: () => void;
}) {
  const io = disabled ? undefined : adapter;
  const eligible = useMemo(() => new Set(selectable), [selectable]);
  const [level, setLevel] = useState<string>();
  const list = useRef<HTMLDivElement>(null),
    anchor = useRef("");
  const [mode, setMode] = useState(false),
    [selected, select] = useState<Set<string>>(new Set());
  const [box, setBox] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  }>();
  const android = /Android/i.test(navigator.userAgent),
    ios =
      /iP(ad|hone|od)/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const mac = ios || /Mac/.test(navigator.platform),
    handheld = phone && (android || ios);
  const identity = (p: string) => adapter?.identities?.[p] ?? p;
  const picked = selectable.filter((p) => selected.has(identity(p))),
    effective = roots(picked),
    chosen = new Set(effective);
  const partial = new Set<string>();
  for (const p of effective) {
    for (let dir = parentFolder(p); dir && !partial.has(dir); dir = parentFolder(dir)) partial.add(dir);
  }
  function subject(p: string) {
    if (!chosen.size) return;
    for (let path = p; path; path = parentFolder(path))
      if (chosen.has(path)) return path;
  }
  function inherited(p: string) {
    const root = subject(p);
    return !!root && root !== p;
  }
  const cursor = useRef("");
  function exit() {
    setMode(false);
    select(new Set());
    anchor.current = "";
  }
  useEffect(() => {
    exit();
    cursor.current = "";
    setLevel(undefined);
  }, [scope]);
  function resetFocus(onlyFromList = false) {
    requestAnimationFrame(() => {
      if (document.querySelector("dialog[open]")) return;
      if (
        onlyFromList &&
        document.activeElement !== document.body &&
        !list.current?.contains(document.activeElement)
      )
        return;
      const buttons = Array.from(list.current?.querySelectorAll<HTMLButtonElement>(".entry-row .entry") || []);
      const same = buttons.find(b => rowAt(b)?.dataset.libraryPath === cursor.current);
      // When the focused row has gone to trash, prefer its next neighbor, then the previous one.
      const index = Math.max(0, Math.min(rows.indexOf(cursor.current), buttons.length - 1));
      (same || buttons[index] || list.current)?.focus({ preventScroll: true });
    });
  }
  const commands = useBatchCommands(
    adapter,
    paths,
    folder,
    (done) => {
      const remaining = picked.filter(
        (p) => !done.some((root) => containsEntry(root, p)),
      );
      if (remaining.length) select(new Set(remaining.map(identity)));
      else exit();
      resetFocus(true);
    },
    browse,
    phone,
  );
  const undoAction = useRef(commands.undo);
  undoAction.current = commands.undo;
  const setFileUndo = adapter?.setFileUndo;
  const available = io && commands.canUndo ? commands.undoCount : 0;
  const lastPointer = useRef<EventTarget | null>(null);
  useEffect(() => {
    if (!setFileUndo) return;
    let previous: number | null | undefined;
    function focus(target: EventTarget | null) {
      const count = fileKeyTarget(target) ? available : null;
      if (count !== previous) {
        previous = count;
        void setFileUndo!(count).catch(() => {});
      }
    }
    const onFocus = (e: Event) => focus(e.target);
    // WebKit can leave focus on body when a pointer activates a list button.
    const target = () =>
      document.activeElement === document.body
        ? lastPointer.current
        : document.activeElement;
    const onPointer = (e: Event) => {
      lastPointer.current = e.target;
      focus(e.target);
    };
    const onBlur = (e: FocusEvent) =>
      focus(e.relatedTarget || lastPointer.current);
    const onUndo = () => {
      if (available && fileKeyTarget(target())) undoAction.current();
    };
    focus(target());
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", onBlur);
    document.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("wenote-file-undo", onUndo);
    return () => {
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", onBlur);
      document.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("wenote-file-undo", onUndo);
    };
  }, [available, setFileUndo]);
  useEffect(
    () => () => {
      void setFileUndo?.(null).catch(() => {});
    },
    [setFileUndo],
  );
  function setRows(items: string[]) {
    setMode(true);
    select(new Set(items.filter(p => eligible.has(p)).map(identity)));
  }
  function toggle(p: string) {
    if (!eligible.has(p) || inherited(p)) return;
    setLevel(parentFolder(p));
    const next = new Set(mode ? selected : []);
    const id = identity(p);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setMode(!android || next.size > 0);
    select(next);
    anchor.current = p;
    cursor.current = p;
  }
  function click(p: string, e: MouseEvent, open: () => void) {
    if (!eligible.has(p)) { if (!mode) open(); return; }
    if (!io || commands.busy) {
      if (!commands.busy) open();
      return;
    }
    if (mac && e.ctrlKey) return;
    if (e.shiftKey) {
      setRows(siblingRange(rows, anchor.current || p, p));
      if (!anchor.current) anchor.current = p;
    } else if (mode || (mac ? e.metaKey : e.ctrlKey)) toggle(p);
    else {
      anchor.current = p;
      open();
    }
    cursor.current = p;
  }
  function selectChildren(parent: string) {
    if (loading || filtered) return;
    setLevel(parent);
    setRows(selectable.filter(path => parentFolder(path) === parent));
  }
  function all() {
    if (loading) return;
    if (filtered) setRows(selectable);
    else if (level !== undefined) selectChildren(level);
    else chooseLevel();
  }
  function sources(fallback?: string) {
    return io
      ? snapshot(
          effective.length ? effective : fallback && eligible.has(fallback) ? [fallback] : [],
          io.revisions,
        )
      : [];
  }
  function act(action: Action, dir?: string) {
    commands.start(action, sources(), dir);
  }
  function clipboard(op: "copy" | "move", fallback?: string) {
    const items = sources(fallback);
    if (!items.length) return;
    commands.setClip({ op, sources: items });
    exit();
    resetFocus();
  }
  function paste(target?: string, move = false) {
    if (commands.clip)
      commands.start(
        move ? "move" : commands.clip.op,
        commands.clip.sources,
        target,
      );
  }
  function keyDown(e: KeyboardEvent) {
    const el = e.target as HTMLElement;
    if (
      !io ||
      commands.busy ||
      e.nativeEvent.isComposing ||
      e.nativeEvent.keyCode === 229 ||
      !fileKeyTarget(el)
    )
      return;
    const mod = mac ? e.metaKey : e.ctrlKey,
      k = e.key.toLowerCase();
    const row = rowAt(el);
    const p = row?.matches(".entry-row") ? row.dataset.libraryPath : undefined;
    if (k === "escape" && el.closest(".popup:has(.popup-list)")) return;
    if (k === "escape") {
      exit();
      commands.setClip(undefined);
    } else if (mod && k === "a") {
      if (p && !filtered) selectChildren(parentFolder(p));
      else all();
    } else if (mod && (k === "c" || (k === "x" && !mac))) {
      clipboard(k === "c" ? "copy" : "move", p);
    } else if (mod && k === "v" && commands.clip) {
      const tree = p && isFolder(p);
      paste(
        tree ? row?.dataset.libraryPath : (folder ?? undefined),
        mac && e.altKey,
      );
    } else if (
      mod &&
      k === "z" &&
      !e.shiftKey &&
      !e.altKey &&
      commands.canUndo
    ) {
      commands.undo();
    } else if (
      ((!mac && k === "delete") || (mac && mod && k === "backspace")) &&
      (p || effective.length)
    ) {
      commands.start("delete", sources(p));
    } else if (
      (k === "arrowdown" || k === "arrowup") &&
      list.current?.contains(el) &&
      rows.length
    ) {
      const here = p || cursor.current;
      const candidates = e.shiftKey && rows.includes(here) ? rows.filter(row => parentFolder(row) === parentFolder(here)) : rows;
      const at = candidates.indexOf(here),
        next =
          candidates[
            Math.max(
              0,
              Math.min(candidates.length - 1, at + (k === "arrowup" ? -1 : 1)),
            )
          ];
      if (e.shiftKey) {
        anchor.current ||= p || next;
        setRows(siblingRange(rows, anchor.current, next));
      } else anchor.current = next;
      cursor.current = next;
      list.current
        .querySelector<HTMLElement>(
          `.entry-row[data-library-path="${CSS.escape(next)}"] .entry`,
        )
        ?.focus();
    } else if (k === " " && p && !el.closest(".tree-expander")) {
      toggle(p);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }
  useEffect(() => {
    const back = (e: Event) => {
      if (mode && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        exit();
      }
    };
    window.addEventListener("wenote-selection-back", back);
    return () => window.removeEventListener("wenote-selection-back", back);
  }, [mode]);
  const drag = useRef<Source[]>([]),
    target = useRef<HTMLElement | null>(null),
    expand = useRef<number | undefined>(undefined);
  const [dragLabel, labelDrag] = useState("");
  function clearTarget() {
    clearTimeout(expand.current);
    target.current?.removeAttribute("data-drop");
    target.current = null;
  }
  function dragEnd() {
    clearTarget();
    drag.current = [];
    labelDrag("");
  }
  function dragStart(e: DragEvent) {
    const row = rowAt(e.target);
    if (!io || !row?.matches(".entry-row") || handheld || commands.busy) return;
    const path = row.dataset.libraryPath!;
    if (!eligible.has(path)) { e.preventDefault(); return; }
    drag.current = snapshot(subject(path) ? effective : [path], io.revisions);
    if (!subject(path)) setRows([path]);
    e.dataTransfer.effectAllowed = "copyMove";
    e.dataTransfer.setData(mime, "selection");
    labelDrag(`移动 ${drag.current.length} 项`);
  }
  function dragOver(e: DragEvent) {
    if (!drag.current.length || !e.dataTransfer.types.includes(mime)) return;
    const row = rowAt(e.target),
      dir = row?.dataset.libraryPath;
    if (
      !row ||
      dir === undefined ||
      filtered || !isFolder(dir) ||
      (row.hasAttribute("data-library-background") && folder === null)
    ) {
      clearTarget();
      return;
    }
    e.preventDefault();
    const invalid = drag.current.some(
      (s) => isFolder(s.source) && containsEntry(s.source, dir),
    );
    const copy = mac ? e.altKey : e.ctrlKey;
    e.dataTransfer.dropEffect = invalid ? "none" : copy ? "copy" : "move";
    labelDrag(
      invalid
        ? "不能放入自身或子目录"
        : `${copy ? "复制" : "移动"} ${drag.current.length} 项`,
    );
    if (target.current !== row) {
      clearTarget();
      target.current = row;
      row.dataset.drop = invalid ? "invalid" : "ready";
      if (!invalid)
        expand.current = window.setTimeout(
          () =>
            row
              .querySelector<HTMLButtonElement>("button[aria-expanded=false]")
              ?.click(),
          600,
        );
    }
  }
  function drop(e: DragEvent) {
    if (!drag.current.length || !e.dataTransfer.types.includes(mime)) return;
    e.preventDefault();
    e.stopPropagation();
    const row = rowAt(e.target);
    if (row && row.dataset.drop === "ready")
      commands.start(
        (mac ? e.altKey : e.ctrlKey) ? "copy" : "move",
        drag.current,
        row.dataset.libraryPath,
      );
    dragEnd();
  }
  const release = useRef<() => void>(() => {});
  useEffect(
    () => () => {
      release.current();
      clearTimeout(expand.current);
    },
    [],
  );
  function marquee(e: PointerEvent<HTMLDivElement>) {
    const el = e.currentTarget;
    if (
      !io ||
      commands.busy ||
      e.pointerType !== "mouse" ||
      e.button !== 0 ||
      (e.target !== el && !(e.target as Element).matches(".list-empty"))
    )
      return;
    e.preventDefault();
    el.focus();
    const bounds = el.getBoundingClientRect(),
      x = e.clientX,
      y = e.clientY,
      origin = y - bounds.top + el.scrollTop;
    let point = { x, y },
      frame = 0,
      moved = false;
    const keep = (mac ? e.metaKey : e.ctrlKey) ? picked : [];
    const draw = () => {
      frame = 0;
      if (!moved) return;
      const speed =
        point.y < bounds.top + 24 ? -12 : point.y > bounds.bottom - 24 ? 12 : 0;
      if (speed) el.scrollTop += speed;
      const start = origin - el.scrollTop + bounds.top;
      const left = Math.min(x, point.x),
        right = Math.max(x, point.x),
        top = Math.min(start, point.y),
        bottom = Math.max(start, point.y);
      const hits = Array.from(el.querySelectorAll<HTMLElement>(".entry-row"))
        .filter((row) => {
          const r = row.getBoundingClientRect();
          return (
            r.right >= left &&
            r.left <= right &&
            r.bottom >= top &&
            r.top <= bottom
          );
        })
        .map((row) => row.dataset.libraryPath!);
      setRows([...keep, ...hits]);
      setBox({
        left,
        top: Math.max(bounds.top, top),
        width: right - left,
        height: Math.max(
          0,
          Math.min(bottom, bounds.bottom) - Math.max(bounds.top, top),
        ),
      });
      if (speed) frame = requestAnimationFrame(draw);
    };
    const move = (ev: globalThis.PointerEvent) => {
      point = { x: ev.clientX, y: ev.clientY };
      moved ||= Math.hypot(point.x - x, point.y - y) > 4;
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      setBox(undefined);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      release.current = () => {};
    };
    release.current = stop;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }
  const touchRows = useRef({ rows, io, busy: commands.busy, setRows });
  touchRows.current = { rows, io, busy: commands.busy, setRows };
  useEffect(() => {
    const el = list.current;
    if (!ios || !el) return;
    let gesture: { start: string; y: number; distance: number } | undefined;
    function point(e: TouchEvent) {
      if (e.touches.length !== 2) return;
      const [a, b] = Array.from(e.touches);
      const x = (a.clientX + b.clientX) / 2,
        y = (a.clientY + b.clientY) / 2;
      const row = document
        .elementFromPoint(x, y)
        ?.closest<HTMLElement>(".entry-row");
      if (row && el?.contains(row))
        return {
          path: row.dataset.libraryPath!,
          y,
          distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        };
    }
    function begin(e: TouchEvent) {
      const p = point(e);
      gesture = p ? { start: p.path, y: p.y, distance: p.distance } : undefined;
    }
    function move(e: TouchEvent) {
      const p = point(e);
      if (!gesture || !p || !touchRows.current.io || touchRows.current.busy)
        return;
      if (
        Math.abs(p.distance - gesture.distance) >
        Math.max(8, gesture.distance * 0.12)
      ) {
        gesture = undefined;
        return;
      }
      if (Math.abs(p.y - gesture.y) < 10) return;
      e.preventDefault();
      anchor.current = gesture.start;
      touchRows.current.setRows(
        siblingRange(touchRows.current.rows, gesture.start, p.path),
      );
    }
    function end() {
      gesture = undefined;
    }
    el.addEventListener("touchstart", begin, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      el.removeEventListener("touchstart", begin);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, [ios, scope]);
  useEffect(() => {
    const ignore = (e: globalThis.DragEvent) => {
      if (
        e.dataTransfer?.types.includes(mime) &&
        !(e.target as Element)?.closest?.(".entry-events [data-library-path]")
      ) {
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = "none";
      }
    };
    document.addEventListener("dragover", ignore, true);
    document.addEventListener("drop", ignore, true);
    return () => {
      document.removeEventListener("dragover", ignore, true);
      document.removeEventListener("drop", ignore, true);
    };
  }, []);
  function checkbox(p: string) {
    if (!mode || !eligible.has(p)) return null;
    const root = subject(p);
    const covered = !!root && root !== p;
    return (
      <label
        className="entry-select"
        title={covered ? "随上级文件夹" : `选择 ${entryName(p)}`}
      >
        <input
          type="checkbox"
          aria-label={`选择 ${p}`}
          ref={node => { if (node) node.indeterminate = partial.has(p); }}
          checked={!!root}
          disabled={!io || covered || commands.busy}
          onChange={() => toggle(p)}
        />
      </label>
    );
  }
  return {
    mode,
    enter: () => {
      setMode(true);
      resetFocus();
    },
    exit: () => {
      exit();
      commands.setClip(undefined);
    },
    all,
    level,
    effective,
    filtered,
    selectChildren,
    focus: (p: string) => { cursor.current = p; setLevel(parentFolder(p)); },
    count: effective.length,
    act,
    clipboard,
    paste,
    commands,
    list,
    click,
    checkbox,
    mac,
    android,
    keyDown,
    marquee,
    dragStart,
    dragOver,
    drop,
    dragEnd,
    dragLabel,
    box,
    androidHold: (p: string) => {
      if (android && io && !commands.busy && eligible.has(p)) {
        toggle(p);
        return true;
      }
      return false;
    },
    inherited,
    selected: (p: string) => !!subject(p),
    cut: (p: string) =>
      commands.clip?.op === "move" &&
      commands.clip.sources.some((s) => containsEntry(s.source, p)),
  };
}
