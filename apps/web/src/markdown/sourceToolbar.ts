import { isolateHistory } from "@codemirror/commands";
import type { EditorView } from "@codemirror/view";
import { formatSelection } from "./format";
import { delimiters, type ActionId, type ActionOptions, type MarkId } from "./toolbar";

const prefixes = { quote: "> ", bullet: "- ", ordered: "1. ", task: "- [ ] " } as const;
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
  let fenceSize = 3;
  if (id === "code-block") {
    for (const run of selected.matchAll(/`+/g)) fenceSize = Math.max(fenceSize, run[0].length + 1);
  }
  const fence = "`".repeat(fenceSize);
  const samples: Partial<Record<ActionId, [string, string]>> = {
    "code-block": [fence + "\n" + (selected || "代码") + "\n" + fence, selected || "代码"],
    table: ["| 列 1 | 列 2 |\n| --- | --- |\n| 内容 | 内容 |", "列 1"],
    "horizontal-rule": ["---", ""],
    math: ["$$\n" + (selected || "x = y") + "\n$$", selected || "x = y"],
    mermaid: diagram ? ["```mermaid\n" + diagram + "\n```", ""] : undefined,
  };
  const sample = samples[id];
  if (!sample) return;
  const before = state.sliceDoc(Math.max(0, from - 2), from), after = state.sliceDoc(to, Math.min(state.doc.length, to + 2));
  const prefix = before ? "\n".repeat(2 - (before.match(/\n*$/)![0].length)) : "";
  const suffix = after ? "\n".repeat(2 - (after.match(/^\n*/)![0].length)) : "";
  const [block, field] = sample, offset = field ? block.indexOf(field) : block.length;
  const anchor = from + prefix.length + offset;
  view.dispatch({ changes: { from, to, insert: prefix + block + suffix }, selection: { anchor, head: anchor + field.length },
    annotations: isolateHistory.of("full"), userEvent: "input.format", scrollIntoView: true });
  view.focus();
}
