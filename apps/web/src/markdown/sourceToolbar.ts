import { isolateHistory } from "@codemirror/commands";
import type { EditorView } from "@codemirror/view";
import { formatSelection } from "./format";
import { delimiters, prefixes, sourceBlock, type ActionId, type ActionOptions, type MarkId } from "./toolbar";

export function sourceAction(view: EditorView, id: ActionId, { level = 0, diagram }: ActionOptions = {}) {
  if (id in delimiters) {
    const delimiter = delimiters[id as MarkId];
    formatSelection(view, delimiter, delimiter, "");
    return;
  }
  if (id === "heading" || id in prefixes) {
    const prefix = id === "heading" ? (level ? "#".repeat(level) + " " : "") : prefixes[id as keyof typeof prefixes];
    formatSelection(view, prefix, "", "");
    return;
  }
  const { state } = view, { from, to } = state.selection.main;
  const selected = state.sliceDoc(from, to);
  const result = sourceBlock(id, selected, state.sliceDoc(Math.max(0, from - 2), from),
    state.sliceDoc(to, Math.min(state.doc.length, to + 2)), diagram);
  if (!result) return;
  const anchor = from + result.offset;
  view.dispatch({ changes: { from, to, insert: result.insert }, selection: { anchor, head: anchor + result.length },
    annotations: isolateHistory.of("full"), userEvent: "input.format", scrollIntoView: true });
  view.focus();
}
