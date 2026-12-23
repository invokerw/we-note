import { useLayoutEffect, useState, type ReactPortal } from "react";
import { createPortal } from "react-dom";
import { Code } from "../../markdown/MarkdownView";
import { MermaidDiagram } from "../../markdown/MermaidDiagram";
import { Formula } from "./Formula";
import { editorRanges, wrapEditorTag } from "../../markdown/tagHighlights";
import { renderWikiLinks } from "./wikiLinks";

// Search only one representation of the text. Diagrams have no text in the
// rendered image, so their source stays searchable even when collapsed.
export const irFindExcluded = [
  ".vditor-ir__node--expand > .vditor-ir__preview",
  ".vditor-ir__node:not(.vditor-ir__node--expand) > .vditor-ir__marker--pre:has(+ .vditor-ir__preview :is(code,.katex,.katex-error))",
].join(",");

// Lute keeps the editable source immediately before each preview. Mark only
// these previews as rendered so Vditor skips its CDN loaders and excludes the
// generated contents from Markdown, including during incremental parsing.
export function prepareIR(html: string) {
  const wiki = html.includes("[[") || html.includes("[<wbr>[");
  const tags = html.includes("#");
  if (!wiki && !tags && !html.includes("vditor-ir__preview")) return html;
  const template = document.createElement("template");
  template.innerHTML = html;
  for (const preview of template.content.querySelectorAll<HTMLElement>(
    '[data-type="code-block"] > .vditor-ir__preview, [data-type="math-block"] > .vditor-ir__preview, ' +
    'code[data-type="math-inline"] + .vditor-ir__preview',
  )) {
    preview.dataset.render = "1";
    preview.contentEditable = "false";
    preview.replaceChildren();
  }
  if (wiki) renderWikiLinks(template.content);
  // Wrap in the detached IR fragment so Lute keeps caret markers and reads
  // the same text on serialization. Only confirmed tags get visible styles.
  if (tags) for (const [range, name] of Array.from(editorRanges(template.content)).reverse()) {
    if (range.endContainer.parentNode !== range.startContainer.parentNode) {
      // #_one_ can end in a nested emphasis marker. Only include whole elements.
      const end = range.endContainer.parentElement?.closest('[data-type="em"],[data-type="strong"]');
      if (!end || end.parentNode !== range.startContainer.parentNode || !name.endsWith(end.textContent ?? "")) continue;
      range.setEndAfter(end);
    }
    const span = document.createElement("span");
    span.className = wrapEditorTag(name.length + 1) ? "tag-candidate note-tag-wrap" : "tag-candidate";
    range.surroundContents(span);
  }
  return template.innerHTML;
}

function renderCode(code: Element, source: string) {
  const inline = code.getAttribute("data-type") === "math-inline";
  if (inline || code.classList.contains("language-math")) return <Formula source={source} block={!inline} />;
  if (code.classList.contains("language-mermaid")) return <MermaidDiagram source={source.trimEnd()} editing zoom={false} />;
  return <Code className={code.className}>{source}</Code>;
}

// Vditor's native code paste bypasses the local renderer. Chromium can also
// split one multiline insertion into adjacent code elements, losing lines on
// reparse. Keep the insertion in one text node and let IR handle normal input.
function insertCode(event: ClipboardEvent | InputEvent) {
  if (event.defaultPrevented || !event.cancelable) return;
  if (event instanceof InputEvent && (event.isComposing || event.inputType !== "insertText" || !event.data?.match(/[\r\n]/))) return;
  const text = event instanceof ClipboardEvent ? event.clipboardData?.getData("text/plain") : event.data;
  const selection = window.getSelection();
  if (!text || !selection?.rangeCount) return;
  const range = selection.getRangeAt(0);
  const start = range.startContainer;
  const code = (start instanceof Element ? start : start.parentElement)?.closest("pre.vditor-ir__marker--pre > code");
  const root = event.currentTarget as HTMLElement;
  if (!code || !root.contains(code) || !code.contains(range.endContainer)) return;
  event.preventDefault();
  event.stopPropagation();
  const inserted = document.createTextNode(text.replace(/\r\n?/g, "\n"));
  range.deleteContents();
  range.insertNode(inserted);
  selection.collapse(inserted, inserted.length);
  root.dispatchEvent(new InputEvent("input", { inputType: "insertText", data: inserted.data, bubbles: true }));
}

// Vditor replaces blocks on input, paste and undo. Reuse unaffected portals
// so typing elsewhere doesn't restart diagrams or invalidate their blob URLs.
export function IRPreviews({ root }: { root: HTMLElement }) {
  const [portals, setPortals] = useState<ReactPortal[]>([]);
  useLayoutEffect(() => {
    const active = new Map<HTMLElement, { source: string; language: string; portal: ReactPortal }>();
    let id = 0;
    const selector = '.vditor-ir__preview[contenteditable="false"]';
    function sync(previews: Iterable<HTMLElement>) {
      let changed = false;
      for (const preview of active.keys()) {
        if (root.contains(preview)) continue;
        active.delete(preview);
        changed = true;
      }
      for (const preview of previews) {
        if (!root.contains(preview)) continue;
        const marker = preview.previousElementSibling;
        const code = marker?.matches("code") ? marker : marker?.querySelector("code");
        if (!code) continue;
        const source = code.textContent ?? "";
        const last = active.get(preview);
        if (last && last.language === code.className && last.source === source) continue;
        // Undo can restore a copy of the old result. Give React a fresh mount
        // inside the preview without touching the source or the caret.
        const mount = document.createElement("span");
        preview.replaceChildren(mount);
        const portal = createPortal(renderCode(code, source), mount, String(++id));
        active.set(preview, { source, language: code.className, portal });
        changed = true;
      }
      if (changed) setPortals(Array.from(active.values(), entry => entry.portal));
    }
    sync(root.querySelectorAll<HTMLElement>(selector));
    const observer = new MutationObserver(records => {
      const changed = new Set<HTMLElement>();
      for (const { target, addedNodes } of records) {
        const element = target instanceof Element ? target : target.parentElement;
        if (element?.closest(".vditor-ir__preview")) continue;
        // Language suggestions and some input methods edit markers in place.
        const sibling = element?.closest(".vditor-ir__node")?.querySelector<HTMLElement>(`:scope > ${selector}`);
        if (sibling) changed.add(sibling);
        for (const node of addedNodes) {
          if (!(node instanceof HTMLElement)) continue;
          if (node.matches(selector)) changed.add(node);
          node.querySelectorAll<HTMLElement>(selector).forEach(preview => changed.add(preview));
        }
      }
      sync(changed);
    });
    observer.observe(root, { childList: true, characterData: true, subtree: true });
    root.addEventListener("beforeinput", insertCode, true);
    root.addEventListener("paste", insertCode, true);
    return () => {
      observer.disconnect();
      root.removeEventListener("beforeinput", insertCode, true);
      root.removeEventListener("paste", insertCode, true);
    };
  }, [root]);
  return portals;
}
