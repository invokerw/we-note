import { EditorView as CodeView } from "@codemirror/view";
import { Plugin, PluginKey, TextSelection } from "@milkdown/kit/prose/state";
import { Decoration, DecorationSet, type EditorView } from "@milkdown/kit/prose/view";
import type { Field, FindSurface, Paint } from "./matches";
import { paintSource } from "./sourceFind";

const key = new PluginKey<DecorationSet>("wenote-find");
export const richFindPlugin = new Plugin({
  key,
  state: {
    init: () => DecorationSet.empty,
    apply: (tr, old: DecorationSet) => tr.getMeta(key) ?? (tr.docChanged ? DecorationSet.empty : old),
  },
  props: { decorations: (state) => key.getState(state) },
});

export function richSurface(view: EditorView): FindSurface {
  const starts = new Map<string, number>(),
    codeAt = new Map<number, string>();
  const pane = view.dom.closest<HTMLElement>(".document-mode")!;
  let paint: Paint | null = null,
    frame = 0;
  function paintCode(reveal = false) {
    for (const host of view.dom.querySelectorAll<HTMLElement>(".milkdown-code-block .cm-editor")) {
      const cm = CodeView.findFromDOM(host);
      if (!cm) continue;
      const block = host.closest(".milkdown-code-block")!;
      const pos = view.posAtDOM(
        block.parentNode!,
        Array.prototype.indexOf.call(block.parentNode!.childNodes, block),
      );
      const id = codeAt.get(pos + 1);
      paintSource(cm, id && paint?.matches.fields.has(id) ? paint : null, id ?? "", reveal);
    }
  }
  // Crepe mounts and releases the inner CodeMirror views as code blocks scroll.
  const observer = new MutationObserver((records) => {
    if (
      records.some((r) =>
        Array.from(r.addedNodes).some(
          (n) => n instanceof Element && (n.matches(".cm-editor") || n.querySelector(".cm-editor")),
        ),
      )
    )
      paintCode();
  });
  function paintText() {
    frame = 0;
    const marks: Decoration[] = [];
    if (paint) {
      const { current, all, matches } = paint;
      let from = 0,
        to = Infinity;
      if (all && matches.total > 1200) {
        const box = pane.getBoundingClientRect(),
          left = box.left + box.width / 2;
        from = Math.max(0, (view.posAtCoords({ left, top: box.top + 1 })?.pos ?? 0) - 256);
        to = (view.posAtCoords({ left, top: box.bottom - 1 })?.pos ?? view.state.doc.content.size) + 256;
      }
      for (const id of all ? matches.fields.keys() : [current.key]) {
        const start = starts.get(id)!;
        if (codeAt.has(start) || start > to || start + matches.fields.get(id)!.text.length < from)
          continue;
        for (const hit of all ? matches.within(id, from - start, to - start) : [current])
          marks.push(
            Decoration.inline(start + hit.from, start + hit.to, {
              class: hit.index === current.index ? "note-find-current" : "note-find-hit",
            }),
          );
      }
    }
    view.dispatch(
      view.state.tr
        .setMeta(key, DecorationSet.create(view.state.doc, marks))
        .setMeta("addToHistory", false),
    );
  }
  function scroll() {
    if (paint?.all && paint.matches.total > 1200 && !frame) frame = requestAnimationFrame(paintText);
  }
  return {
    fields() {
      const fields: Field[] = [];
      starts.clear();
      codeAt.clear();
      view.state.doc.descendants((node, pos) => {
        if (!node.isTextblock) return;
        let text = "",
          start = pos + 1;
        const flush = () => {
          if (!text) return;
          const id = String(fields.length);
          fields.push({ key: id, text, heading: node.type.name === "heading" });
          starts.set(id, start);
          if (node.type.name === "code_block") codeAt.set(start, id);
          text = "";
        };
        node.forEach((child, offset) => {
          if (child.isText) {
            if (!text) start = pos + 1 + offset;
            text += child.text;
          } else flush();
        });
        flush();
        return false;
      });
      return fields;
    },
    selection() {
      const { from, to } = view.state.selection;
      return view.state.doc.textBetween(from, to, "\n");
    },
    paint(next, reveal) {
      if (!next && !paint) return;
      paint = next;
      if (next) {
        if (codeAt.size) observer.observe(view.dom, { childList: true, subtree: true });
        pane.addEventListener("scroll", scroll);
        if (reveal) {
          const start = starts.get(next.current.key)!;
          const rect = codeAt.has(start)
            ? (view.nodeDOM(start - 1) as Element).getBoundingClientRect()
            : view.coordsAtPos(start + next.current.from);
          const box = pane.getBoundingClientRect();
          if (rect.top < box.top || rect.bottom > box.bottom)
            pane.scrollTop += rect.top - box.top - box.height / 2;
        }
      } else {
        observer.disconnect();
        pane.removeEventListener("scroll", scroll);
        cancelAnimationFrame(frame);
      }
      paintText();
      paintCode(reveal);
    },
    finish(hit) {
      const start = starts.get(hit.key)!;
      view.dispatch(
        view.state.tr.setSelection(
          TextSelection.create(view.state.doc, start + hit.from, start + hit.to),
        ),
      );
      view.focus();
    },
  };
}
