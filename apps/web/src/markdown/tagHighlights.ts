import { useEffect, useRef, type RefObject } from "react";
import { domHighlights, DomField } from "../find/dom";
import { boundary, tagTokens, trackInlineHTML, validTag } from "../tags";
import type { RichWriting } from "./crepeSource";
import { bodyTagNames } from "./document";

const highlightName = "wenote-note-tags";
const prefixName = "wenote-tag-prefix";
// Keep short tags together on narrow screens. Longer labels may wrap within a line.
export const wrapEditorTag = (lengthWithHash: number) => lengthWithHash > 13;
export const richEditor = ".ProseMirror,.vditor-ir [contenteditable=true]";
export const excluded =
  'code, pre:not(.vditor-reset), a, .wenote-wiki, .crepe-wiki-syntax, .vditor-ir__marker, .vditor-ir__preview, [data-type="a"], [data-type^="link-ref"], [data-type="img"], [data-type="backslash"], [data-type*="math"], [data-type*="yaml"], [data-type*="html"], .katex, .cm-editor';

// Decorations and Vditor's temporary caret markers can split a token across
// text nodes. Keep the native nodes intact so undo and serialization are unaffected.
export function editorRanges(editor: HTMLElement | DocumentFragment, names?: Set<string>) {
  const ranges = new Map<Range, string>();
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  const html: string[] = [];
  let block: Element | null = null;
  for (let node; (node = walker.nextNode());) {
    if (!(node instanceof Text) || !/[#<]/.test(node.data)) continue;
    const parent = node.parentElement;
    if (!parent) continue;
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
    // Mapped decorations may stop one character before newly typed text.
    // Include that text when testing the whole token (especially a trailing slash).
    const wrapper = parent.matches(".note-inline-tag:not(.tag-candidate)") ? parent : node;
    const nodes = [node];
    for (let next = wrapper.nextSibling; next; next = next.nextSibling) {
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
    const field = new DomField("", parent, nodes);
    // The boundary must be identical before and after ProseMirror wraps a
    // match, including a hash immediately following a link or bold text.
    const previous = wrapper.previousSibling;
    for (const match of field.text.matchAll(tagTokens)) {
      const start = match.index;
      if (start >= node.length) break;
      const before = start ? field.text[start - 1] : previous?.textContent?.at(-1);
      if (before && !boundary.test(before)) continue;
      // The detached Vditor render can only identify candidates. On the live
      // editor, the parsed Markdown determines which names are eligible.
      if (names ? !names.has(match[1]) : !validTag(match[1])) continue;
      ranges.set(field.range(start, start + match[0].length), match[1]);
    }
  }
  return ranges;
}

export function useTagHighlights(
  root: RefObject<HTMLElement | null>,
  text: string,
  writing?: RefObject<RichWriting | null>,
) {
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
      if (writing?.current?.paintTags) {
        // A decoration update replaces the old text nodes, invalidating the DOM ranges.
        if (writing.current.paintTags(marks.current.keys())) return schedule();
      } else if (editor) {
        // Only touch the wrappers provided by each editor's render pipeline.
        // Replacing live text nodes here would invalidate selections and IME input.
        const tags = new Set<Element>();
        for (const [range, name] of marks.current) {
          const tag = range.startContainer.parentElement?.closest(".tag-candidate");
          if (tag && tag.textContent === "#" + name) tags.add(tag);
        }
        for (const tag of editor.querySelectorAll(".tag-candidate")) {
          tag.classList.toggle("note-inline-tag", tags.has(tag));
        }
      }
      if (fallback) {
        const layer = fallback.paint(function* () {
          for (const range of marks.current.keys()) {
            if (!range.startContainer.parentElement?.closest(".note-inline-tag"))
              yield { range, current: false };
          }
        });
        // The fallback lives on document.body, outside the editor's theme scope.
        layer.dataset.markdownTheme = host!.dataset.markdownTheme;
      } else {
        const highlight = new Highlight();
        const prefixes = new Highlight();
        // Search matches take precedence over a persistent tag decoration.
        highlight.priority = -2;
        prefixes.priority = -1;
        for (const range of marks.current.keys()) {
          highlight.add(range);
          const hash = range.cloneRange();
          hash.setEnd(range.startContainer, range.startOffset + 1);
          prefixes.add(hash);
        }
        CSS.highlights.set(highlightName, highlight);
        CSS.highlights.set(prefixName, prefixes);
      }
    }
    // Both editors mount asynchronously and can redraw without changing Markdown.
    const observer = new MutationObserver(schedule);
    host.addEventListener("compositionend", schedule);
    observer.observe(host, {
      childList: true,
      characterData: true,
      subtree: true,
      attributeFilter: fallback ? ["data-markdown-theme"] : undefined,
    });
    update.current = (value) => {
      source = value;
      schedule();
    };
    return () => {
      update.current = null;
      worker?.terminate();
      observer.disconnect();
      host.removeEventListener("compositionend", schedule);
      cancelAnimationFrame(frame);
      marks.current.clear();
      if (native) {
        CSS.highlights.delete(highlightName);
        CSS.highlights.delete(prefixName);
      }
      fallback?.clear();
    };
  }, [root, writing]);
  useEffect(() => update.current?.(text), [root, text]);
  return marks;
}
