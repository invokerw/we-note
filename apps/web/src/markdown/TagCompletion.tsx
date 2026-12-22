import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { isolateHistory } from "@codemirror/commands";
import type { EditorView } from "@codemirror/view";
import { TagChoices } from "../TagBrowser";
import { useTags } from "../TagLibrary";
import { bodyTags, suggestTags, validTag } from "../tags";
import { excluded, richEditor, useTagHighlights } from "./tagHighlights";
import { parseMarkdown } from "./document";
import { unclosedBacktick } from "./wikilinkCompletion";
import type { RichWriting } from "./crepeSource";

type Point = { left: number; top: number; bottom: number };
type Menu = { term: string; position: Point; valid(): boolean; replace(value: string): void };

// A textarea has no DOM Range at the cursor. Mirror its wrapping only when
// there is a tag prefix, then discard the mirror immediately.
function textareaPoint(input: HTMLTextAreaElement, pos: number) {
  const mirror = document.createElement("div"),
    marker = document.createElement("span");
  const style = getComputedStyle(input),
    box = input.getBoundingClientRect();
  Object.assign(mirror.style, {
    position: "fixed",
    visibility: "hidden",
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
    left: box.left - input.scrollLeft + "px",
    top: box.top - input.scrollTop + "px",
    width: input.clientWidth + "px",
    font: style.font,
    padding: style.padding,
    letterSpacing: style.letterSpacing,
    lineHeight: style.lineHeight,
    tabSize: style.tabSize,
  });
  marker.textContent = "\u200b";
  mirror.append(input.value.slice(0, pos), marker);
  document.body.append(mirror);
  const point = marker.getBoundingClientRect();
  mirror.remove();
  return point;
}

function prefixAt(text: string, to: number) {
  const line = text.slice(text.lastIndexOf("\n", to - 1) + 1, to);
  const match = /#([\p{L}\p{M}\p{N}_/-]+)$/u.exec(line);
  if (!match || !validTag(match[1])) return;
  const before = line.slice(0, match.index);
  if (
    /\[\[[^\]]*$|\[[^\]]*$|\]\([^)]*$/.test(before) ||
    unclosedBacktick(before) ||
    (before.match(/(?<!\\)\$/g)?.length ?? 0) % 2
  )
    return;
  const from = to - match[0].length;
  // Validate in context, including fenced blocks, links, and front matter.
  if (!bodyTags(text, parseMarkdown(text)).some((t) => t.start === from)) return;
  return { from, term: match[1] };
}

function atCaret(root: HTMLElement, cm: EditorView | null, writing: RichWriting | null): Menu | undefined {
  const active = document.activeElement;
  if (!active || !root.contains(active)) return;
  if (cm?.hasFocus) {
    const { head, empty } = cm.state.selection.main;
    if (!empty || cm.composing) return;
    const prefix = prefixAt(cm.state.doc.toString(), head);
    const position = prefix && cm.coordsAtPos(head);
    if (!prefix || !position) return;
    const doc = cm.state.doc;
    return {
      ...prefix,
      position,
      valid: () => cm.hasFocus && cm.state.doc === doc && cm.state.selection.main.head === head,
      replace(insert) {
        cm.dispatch({
          changes: { from: prefix.from, to: head, insert },
          selection: { anchor: prefix.from + insert.length },
          annotations: isolateHistory.of("full"),
          userEvent: "input.complete",
          scrollIntoView: true,
        });
      },
    };
  }
  if (active instanceof HTMLTextAreaElement && active.matches(".vditor-sv")) {
    const head = active.selectionStart;
    if (head !== active.selectionEnd) return;
    const prefix = prefixAt(active.value, head);
    if (!prefix) return;
    return {
      ...prefix,
      position: textareaPoint(active, head),
      valid: () =>
        document.activeElement === active && active.selectionStart === head && active.selectionEnd === head,
      replace(value) {
        active.setSelectionRange(prefix.from, head);
        document.execCommand("insertText", false, value);
      },
    };
  }
  const selection = window.getSelection();
  if (!selection?.isCollapsed || !selection.focusNode || !active.matches(richEditor)) return;
  const { focusNode, focusOffset } = selection;
  // After a Vditor re-render the caret can be just outside the tag span.
  const before = focusNode.childNodes[focusOffset - 1];
  const node = before instanceof Element && before.matches(".tag-candidate") ? before.lastChild : focusNode;
  if (!(node instanceof Text) || !active.contains(node) || node.parentElement?.closest(excluded)) return;
  const head = node === focusNode ? focusOffset : node.length;
  const prefix = prefixAt(node.data, head);
  if (!prefix) return;
  const caret = new Range();
  caret.setStart(node, head);
  return {
    ...prefix,
    position: caret.getBoundingClientRect(),
    valid: () =>
      node.isConnected &&
      selection.isCollapsed &&
      selection.focusNode === focusNode &&
      selection.focusOffset === focusOffset,
    replace(value) {
      if (writing?.replaceTag) return writing.replaceTag(head - prefix.from, value);
      selection.setBaseAndExtent(node, prefix.from, node, head);
      document.execCommand("insertText", false, value);
    },
  };
}

export function TagCompletion({
  root,
  editor,
  writing,
  text,
}: {
  root: RefObject<HTMLElement | null>;
  editor: RefObject<EditorView | null>;
  writing?: RefObject<RichWriting | null>;
  text: string;
}) {
  const library = useTags();
  const highlights = useTagHighlights(root, text, writing);
  const [menu, show] = useState<Menu>();
  const [selected, select] = useState(-1);
  const popup = useRef<HTMLDivElement>(null);
  const ensure = library?.ensure;
  const nodes = menu && library?.nodes ? suggestTags(library.nodes, menu.term) : [];
  const suppress = useRef(false);
  const close = () => show(undefined);
  const choose = (name: string) => {
    close();
    if (!menu?.valid()) return;
    suppress.current = true;
    menu.replace("#" + name);
    suppress.current = false;
  };

  useEffect(() => {
    const host = root.current;
    if (!host || !ensure) return;
    let frame = 0,
      composing = false;
    function schedule(event: Event) {
      cancelAnimationFrame(frame);
      const input = event as InputEvent;
      if (
        suppress.current ||
        composing ||
        input.isComposing ||
        input.inputType?.startsWith("history") ||
        /Paste|Drop/.test(input.inputType ?? "")
      )
        return close();
      frame = requestAnimationFrame(() => {
        const next = atCaret(host!, editor.current, writing?.current ?? null);
        if (next) ensure!();
        select(-1);
        show(next);
      });
    }
    function start() {
      composing = true;
      cancelAnimationFrame(frame);
      close();
    }
    function end(e: Event) {
      composing = false;
      schedule(e);
    }
    host.addEventListener("input", schedule, true);
    host.addEventListener("beforeinput", schedule, true);
    host.addEventListener("compositionstart", start, true);
    host.addEventListener("compositionend", end, true);
    host.addEventListener("focusout", close);
    return () => {
      cancelAnimationFrame(frame);
      host.removeEventListener("input", schedule, true);
      host.removeEventListener("beforeinput", schedule, true);
      host.removeEventListener("compositionstart", start, true);
      host.removeEventListener("compositionend", end, true);
      host.removeEventListener("focusout", close);
    };
  }, [root, editor, writing, ensure]);
  useLayoutEffect(() => {
    if (!menu) return;
    const box = popup.current;
    if (box) {
      const { left, top, bottom } = menu.position;
      box.style.left = Math.max(5, Math.min(left, innerWidth - box.offsetWidth - 5)) + "px";
      box.style.top =
        Math.max(5, bottom + box.offsetHeight < innerHeight ? bottom + 4 : top - box.offsetHeight - 4) + "px";
    }
    function key(e: KeyboardEvent) {
      if (e.isComposing || e.ctrlKey || e.altKey || e.metaKey || !nodes.length) return;
      if (e.key === "Escape") close();
      else if (e.key === "ArrowDown") select((selected + 1) % nodes.length);
      else if (e.key === "ArrowUp") select(selected <= 0 ? nodes.length - 1 : selected - 1);
      else if ((e.key === "Tab" || e.key === "Enter") && nodes[selected]) choose(nodes[selected].name);
      else return;
      e.preventDefault();
      e.stopPropagation();
    }
    const check = () => {
      // A selectionchange for the previous prefix can follow the next input.
      if (!menu.valid()) show((current) => (current === menu ? undefined : current));
    };
    const back = (e: Event) => {
      if (nodes.length) e.preventDefault();
      close();
    };
    const host = root.current;
    host?.addEventListener("keydown", key, true);
    host?.addEventListener("scroll", close, true);
    document.addEventListener("selectionchange", check);
    window.addEventListener("wenote-choice-back", back);
    return () => {
      host?.removeEventListener("keydown", key, true);
      host?.removeEventListener("scroll", close, true);
      document.removeEventListener("selectionchange", check);
      window.removeEventListener("wenote-choice-back", back);
    };
  });
  function click(event: MouseEvent) {
    if (
      !library ||
      event.button !== 0 ||
      !(event.metaKey || event.ctrlKey) ||
      !(event.target instanceof Element)
    )
      return;
    if (event.target.closest(richEditor)) {
      // ProseMirror selects the entire block on Cmd+mousedown. Hit-test the
      // painted text first and keep the original caret until the click lands.
      const { clientX: x, clientY: y } = event;
      for (const [range, name] of highlights.current) {
        if (
          !Array.from(range.getClientRects()).some(
            (r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom,
          )
        )
          continue;
        event.preventDefault();
        event.stopPropagation();
        if (event.type === "click") library.open(name);
        return;
      }
      return;
    }
    if (event.type !== "click") return;
    let pos: number | null = null;
    if (editor.current?.dom.contains(event.target))
      pos = editor.current.posAtCoords({ x: event.clientX, y: event.clientY });
    else if (event.target instanceof HTMLTextAreaElement) pos = event.target.selectionStart;
    if (pos !== null) {
      const ranges = bodyTags(text, parseMarkdown(text));
      const range = ranges.find((t) => pos! >= t.start && pos! <= t.end);
      if (range) {
        event.preventDefault();
        library.open(range.name);
      }
    }
  }
  useEffect(() => {
    const host = root.current;
    const handle = click;
    host?.addEventListener("mousedown", handle, true);
    host?.addEventListener("click", handle, true);
    return () => {
      host?.removeEventListener("mousedown", handle, true);
      host?.removeEventListener("click", handle, true);
    };
  });
  return nodes.length
    ? createPortal(
        <div className="tag-popup" ref={popup}>
          <TagChoices nodes={nodes} selected={selected} choose={choose} label="补全标签" />
        </div>,
        document.body,
      )
    : null;
}
