import { useEffect, useState, type KeyboardEvent, type RefObject } from "react";
import type Vditor from "vditor";
import { WikiLinkMenu, type WikiMenu } from "../../markdown/WikiLinkMenu";
import { unclosedBacktick, wikiLinkCandidates, wikiLinkContext } from "../../markdown/wikilinkCompletion";
import { wikiExcluded } from "./wikiLinks";

type Completion = WikiMenu & { node: Text; from: number; to: number };

function atCaret(ir: HTMLElement, paths: readonly string[]): Completion | null {
  const selection = window.getSelection();
  const node = selection?.focusNode;
  if (!selection?.isCollapsed || !(node instanceof Text) || !ir.contains(node) || node.parentElement?.closest(wikiExcluded)) return null;
  const to = selection.focusOffset;
  const match = wikiLinkContext(node.data, to);
  if (!match || unclosedBacktick(node.data.slice(0, to))) return null;
  const candidates = wikiLinkCandidates(paths, match.query);
  if (!candidates.length) return null;
  const { left, top, bottom } = selection.getRangeAt(0).getBoundingClientRect();
  return { candidates, selected: 0, node, from: match.from, to, left, top, bottom };
}

export function useWikiCompletion(editor: RefObject<Vditor | null>, paths?: readonly string[], resolve?: (raw: string) => string | undefined) {
  const [menu, setMenu] = useState<Completion | null>(null);
  const close = () => setMenu(null);
  function update() {
    const ir = editor.current?.vditor.ir;
    if (ir && paths && !ir.composingLock) setMenu(atCaret(ir.element, paths));
  }
  useEffect(() => {
    const ir = editor.current?.vditor.ir?.element;
    if (!menu || !ir) return;
    const check = () => {
      const selection = window.getSelection();
      if (!selection?.isCollapsed || selection.focusNode !== menu.node || selection.focusOffset !== menu.to) return close();
      const { left, top, bottom } = selection.getRangeAt(0).getBoundingClientRect();
      const bounds = ir.getBoundingClientRect();
      if (bottom < bounds.top || top > bounds.bottom) return close();
      if (top !== menu.top || bottom !== menu.bottom || left !== menu.left) {
        setMenu(current => current === menu ? { ...menu, left, top, bottom } : current);
      }
    };
    const back = (event: Event) => { event.preventDefault(); close(); };
    const frame = requestAnimationFrame(check);
    document.addEventListener("selectionchange", check);
    ir.addEventListener("scroll", check);
    window.addEventListener("wenote-choice-back", back);
    window.addEventListener("resize", check);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("selectionchange", check);
      ir.removeEventListener("scroll", check);
      window.removeEventListener("wenote-choice-back", back);
      window.removeEventListener("resize", check);
    };
  }, [menu, editor]);

  function choose(path: string) {
    close();
    if (!menu || !menu.node.isConnected) return;
    const { node, from, to } = menu;
    const short = path.replace(/\.md$/, "");
    const target = resolve?.(short) === path ? short
      : !resolve || resolve(path) === path ? path : "/" + path;
    // Lute may leave text on either side of the caret in separate text nodes.
    const range = document.createRange();
    range.setStart(node, from);
    range.setEnd(node, to);
    const tail = node.data.length === to && node.nextSibling instanceof Text ? node.nextSibling : node;
    const start = tail === node ? to : 0;
    if (tail.data.startsWith("]]", start)) range.setEnd(tail, start + 2);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    // Insert plain text through the editing host so Vditor handles undo and rendering.
    document.execCommand("insertText", false, target + "]]");
  }

  function keyDown(event: KeyboardEvent) {
    if (!menu || event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey) return false;
    const { candidates, selected } = menu;
    if (event.key === "Escape") close();
    else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const delta = event.key === "ArrowDown" ? 1 : -1;
      setMenu({ ...menu, selected: (selected + delta + candidates.length) % candidates.length });
    } else if (event.key === "Enter" || event.key === "Tab") choose(candidates[selected]);
    else return false;
    event.preventDefault();
    event.stopPropagation();
    return true;
  }

  return { update, close, keyDown, popup: menu && <WikiLinkMenu wikiMenu={menu} chooseWikiLink={choose} /> };
}
