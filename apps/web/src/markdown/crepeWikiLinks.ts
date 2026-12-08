import type { Node as PMNode } from "@milkdown/kit/prose/model";
import { Plugin, PluginKey, type EditorState } from "@milkdown/kit/prose/state";
import { Decoration, DecorationSet } from "@milkdown/kit/prose/view";
import { wikiLinksIn } from "./document";

type WikiLinkState = { links: DecorationSet; visible: DecorationSet };
const key = new PluginKey<WikiLinkState>("wenote-wiki-links");

function decorate(doc: PMNode) {
  const decorations: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.spec.code) return false;
    if (!node.text || node.marks.some(mark => mark.type.spec.code || mark.type.name === "link")) return;
    for (const { from, to, target, label, href } of wikiLinksIn(node.text)) {
      const range = { from: pos + from, to: pos + to };
      const labelEnd = range.to - 2, labelStart = labelEnd - label.length;
      const syntax = { class: "crepe-wiki-syntax", "aria-hidden": "true" };
      decorations.push(
        Decoration.inline(range.from, labelStart, syntax, { range, syntax: true }),
        Decoration.inline(labelStart, labelEnd, { nodeName: "a", class: "crepe-wiki-link", href, title: target }, { range }),
        Decoration.inline(labelEnd, range.to, syntax, { range, syntax: true }),
      );
    }
  });
  return DecorationSet.create(doc, decorations);
}

function rangeAt(links: DecorationSet, pos: number): { from: number; to: number } | undefined {
  return links.find(pos, pos).find(({ spec }) => spec.range.from < pos && pos < spec.range.to)?.spec.range;
}

export function cursorInWikiLink(state: EditorState) {
  const decorations = key.getState(state);
  return decorations && rangeAt(decorations.links, state.selection.head) !== undefined;
}

export function crepeWikiLinks(open: (href: string, label: string) => boolean | undefined) {
  return new Plugin<WikiLinkState>({
    key,
    state: {
      init(_, state) {
        const links = decorate(state.doc);
        return { links, visible: links };
      },
      apply(tr, previous) {
        if (!tr.docChanged && !tr.selectionSet) return previous;
        const links = tr.docChanged ? decorate(tr.doc) : previous.links;
        const { head, empty } = tr.selection;
        // Keep the label under the pointer through mouseup and click. Keyboard
        // movement into a link reveals its brackets and target for editing.
        if (!empty || tr.getMeta("pointer")) return { links, visible: links };
        const range = rangeAt(links, head);
        if (!range) return { links, visible: links };
        const syntax = links.find(range.from, range.to, spec => spec.range === range && spec.syntax);
        return { links, visible: links.remove(syntax) };
      },
    },
    props: {
      decorations: state => key.getState(state)?.visible,
      handleDOMEvents: {
        click(view, event) {
          if (event.shiftKey || !view.state.selection.empty || !(event.target instanceof Element)) return false;
          const link = event.target.closest<HTMLAnchorElement>("a.crepe-wiki-link");
          if (!link || !open(link.hash, link.textContent ?? "")) return false;
          event.preventDefault();
          return true;
        },
      },
    },
  });
}
