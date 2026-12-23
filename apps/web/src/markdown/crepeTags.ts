import { Plugin, PluginKey } from "@milkdown/kit/prose/state";
import { Decoration, DecorationSet, type EditorView } from "@milkdown/kit/prose/view";
import { wrapEditorTag } from "./tagHighlights";

const key = new PluginKey<DecorationSet>("wenote-tags");
export const crepeTags = new Plugin<DecorationSet>({
  key,
  state: {
    init: () => DecorationSet.empty,
    apply: (tr, previous) => tr.getMeta(key) ?? (tr.docChanged ? previous.map(tr.mapping, tr.doc) : previous),
  },
  props: { decorations: (state) => key.getState(state) },
});

// Only ProseMirror should change its inline markup. Its redraw also triggers
// the DOM observer, so unchanged ranges must not cause another transaction.
export function paintCrepeTags(view: EditorView, ranges: Iterable<Range>) {
  if (view.composing || view.isDestroyed) return false;
  const previous = key.getState(view.state)!.find();
  const next: Decoration[] = [];
  for (const range of ranges) {
    const from = view.posAtDOM(range.startContainer, range.startOffset);
    const to = view.posAtDOM(range.endContainer, range.endOffset);
    if (from < 0 || to <= from) continue;
    const wrap = wrapEditorTag(to - from);
    const attrs = { class: wrap ? "note-inline-tag note-tag-wrap" : "note-inline-tag" };
    next.push(Decoration.inline(from, to, attrs, { inclusiveEnd: true, wrap }));
  }
  if (
    previous.length === next.length &&
    previous.every(
      ({ from, to, spec }, i) =>
        from === next[i].from && to === next[i].to && spec.wrap === next[i].spec.wrap,
    )
  )
    return false;
  view.dispatch(
    view.state.tr.setMeta(key, DecorationSet.create(view.state.doc, next)).setMeta("addToHistory", false),
  );
  return true;
}
