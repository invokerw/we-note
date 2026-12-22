import { useEffect, useRef, type RefObject } from "react";
import { domHighlights, DomField } from "../find/dom";
import { boundary, tagTokens, trackInlineHTML } from "../tags";
import { bodyTagNames } from "./document";

const highlightName = "wenote-note-tags";
export const richEditor = ".ProseMirror,.vditor-ir [contenteditable=true]";
export const excluded =
  'code, pre:not(.vditor-reset), a, .wenote-wiki, .crepe-wiki-syntax, .vditor-ir__marker, .vditor-ir__preview, [data-type="a"], [data-type^="link-ref"], [data-type="img"], [data-type="backslash"], [data-type*="math"], [data-type*="yaml"], [data-type*="html"], .katex, .cm-editor';

// Decorations and Vditor's temporary caret markers can split a token across
// text nodes. Keep the native nodes intact so undo and serialization are unaffected.
function editorRanges(editor: HTMLElement, names: Set<string>) {
  const ranges = new Map<Range, string>();
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  const html: string[] = [];
  let block: Element | null = null;
  for (let node; (node = walker.nextNode());) {
    if (!(node instanceof Text) || !/[#<]/.test(node.data)) continue;
    const parent = node.parentElement!;
    const current = parent.closest("p,h1,h2,h3,h4,h5,h6,li,td,th");
    if (block !== current) {
      html.length = 0;
      block = current;
    }
    if (parent.closest('[data-type="html"],[data-type="html-inline"]')) {
      trackInlineHTML(html, node.data);
      continue;
    }
    if (html.length || !node.data.includes("#") || parent.closest(excluded)) continue;
    const nodes = [node];
    for (let next = node.nextSibling; next; next = next.nextSibling) {
      if (next instanceof Text) nodes.push(next);
      else if (
        next instanceof Element &&
        next.matches('[data-type="em"],[data-type="strong"]') &&
        nodes.at(-1)?.data.endsWith("#") &&
        next.textContent?.startsWith("_")
      ) {
        // Vditor keeps the underscores of #_one_ in separate marker nodes.
        const parts = document.createTreeWalker(next, NodeFilter.SHOW_TEXT);
        for (let part; (part = parts.nextNode());) nodes.push(part as Text);
      } else if (next.nodeName !== "WBR") break;
    }
    const field = new DomField("", editor, nodes);
    for (const match of field.text.matchAll(tagTokens)) {
      const start = match.index;
      if (start >= node.length) break;
      if (!names.has(match[1]) || (start && !boundary.test(field.text[start - 1]))) continue;
      ranges.set(field.range(start, start + match[0].length), match[1]);
    }
  }
  return ranges;
}

export function useTagHighlights(root: RefObject<HTMLElement | null>, text: string) {
  const marks = useRef(new Map<Range, string>());
  const update = useRef<((source: string) => void) | null>(null);
  useEffect(() => {
    const host = root.current;
    if (!host?.matches(".mode-crepe,.mode-ir")) return;
    const native = typeof Highlight !== "undefined" && !!globalThis.CSS?.highlights;
    const fallback = native ? null : domHighlights(host, "tag-rects");
    let frame = 0,
      source = "",
      parsed = "";
    let names = new Set<string>();
    let worker: Worker | null | undefined;
    let parsing = false;
    function schedule() {
      if (!frame) frame = requestAnimationFrame(paint);
    }
    function useMainThread() {
      worker?.terminate();
      worker = null;
      parsing = false;
      schedule();
    }
    // Keep just one snapshot in flight. New input replaces the pending
    // source, so a slow parse can never repaint an older draft.
    function parse(draft: string) {
      if (!/#[\p{L}\p{N}_]/u.test(draft)) names = new Set();
      else if (draft.length < 20000 || worker === null) names = bodyTagNames(draft);
      else {
        try {
          worker ??= new Worker(new URL("../tagIndex.worker.ts", import.meta.url), { type: "module" });
          worker.onmessage = ({ data }: MessageEvent<Set<string>>) => {
            parsed = draft;
            names = data;
            parsing = false;
            schedule();
          };
          worker.onerror = useMainThread;
          worker.postMessage(draft);
          parsing = true;
        } catch {
          useMainThread();
        }
        return;
      }
      parsed = draft;
    }
    function paint() {
      frame = 0;
      if (parsing) return;
      if (source !== parsed) parse(source);
      if (source !== parsed) return;
      const editor = host!.querySelector<HTMLElement>(richEditor);
      marks.current = editor && names.size ? editorRanges(editor, names) : new Map();
      if (fallback) {
        fallback.paint(function* () {
          for (const range of marks.current.keys()) yield { range, current: false };
        });
      } else {
        const highlight = new Highlight();
        // Search matches take precedence over a persistent tag decoration.
        highlight.priority = -1;
        for (const range of marks.current.keys()) highlight.add(range);
        CSS.highlights.set(highlightName, highlight);
      }
    }
    // Both editors mount asynchronously and can redraw without changing Markdown.
    const observer = new MutationObserver(schedule);
    observer.observe(host, { childList: true, characterData: true, subtree: true });
    update.current = (value) => {
      source = value;
      schedule();
    };
    return () => {
      update.current = null;
      worker?.terminate();
      observer.disconnect();
      cancelAnimationFrame(frame);
      marks.current.clear();
      if (native) CSS.highlights.delete(highlightName);
      fallback?.clear();
    };
  }, [root]);
  useEffect(() => update.current?.(text), [root, text]);
  return marks;
}
