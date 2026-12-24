import { StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import type { FindSurface, Paint } from "./matches";

type MarkedField = { paint: Paint; key: string };
const show = StateEffect.define<MarkedField | null>();
const state = StateField.define<MarkedField | null>({
  create: () => null,
  update(previous, tr) {
    for (const e of tr.effects) if (e.is(show)) return e.value;
    return tr.docChanged ? null : previous;
  },
});
const normal = Decoration.mark({ class: "note-find-hit" }),
  active = Decoration.mark({ class: "note-find-current" });
function marks(view: EditorView) {
  const field = view.state.field(state);
  if (!field) return Decoration.none;
  const { paint, key } = field;
  if (!paint.all)
    return key === paint.current.key
      ? Decoration.set([active.range(paint.current.from, paint.current.to)])
      : Decoration.none;
  const items = [];
  let end = -1;
  for (const range of view.visibleRanges) {
    for (const hit of paint.matches.within(key, range.from, range.to)) {
      if (hit.from < end) continue;
      items.push((hit.index === paint.current.index ? active : normal).range(hit.from, hit.to));
      end = hit.to;
    }
  }
  return Decoration.set(items);
}
export const sourceFindExtension = [
  state,
  ViewPlugin.fromClass(
    class {
      decorations;
      constructor(view: EditorView) {
        this.decorations = marks(view);
      }
      update(u: ViewUpdate) {
        if (u.viewportChanged || u.startState.field(state) !== u.state.field(state))
          this.decorations = marks(u.view);
      }
    },
    { decorations: (plugin) => plugin.decorations },
  ),
];

export function sourceSurface(view: EditorView): FindSurface {
  return {
    sourceText: true,
    fields: () => [{ key: "text", text: view.state.doc.toString() }],
    selection() {
      const { from, to } = view.state.selection.main;
      return { key: "text", from, text: view.state.sliceDoc(from, to) };
    },
    paint: (paint, reveal) => paintSource(view, paint, "text", reveal),
    finish(hit) {
      view.dispatch({ selection: { anchor: hit.from, head: hit.to } });
      view.focus();
    },
  };
}

export function paintSource(view: EditorView, paint: Paint | null, key: string, reveal: boolean) {
  const previous = view.state.field(state, false);
  if (previous === undefined || (!paint && !previous) || (previous?.paint === paint && !reveal)) return;
  const effects: StateEffect<unknown>[] = [show.of(paint ? { paint, key } : null)];
  if (paint && reveal && paint.current.key === key)
    effects.push(EditorView.scrollIntoView(paint.current.from, { y: "center" }));
  view.dispatch({ effects });
}
