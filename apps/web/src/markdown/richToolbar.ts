import { commandsCtx, editorViewCtx } from "@milkdown/kit/core";
import type { Ctx } from "@milkdown/kit/ctx";
import { closeHistory } from "@milkdown/kit/prose/history";
import { wrapRangeInList } from "@milkdown/kit/prose/schema-list";
import {
  codeBlockSchema, createCodeBlockCommand, insertHrCommand, paragraphSchema, setBlockTypeCommand,
  toggleEmphasisCommand, toggleInlineCodeCommand, toggleStrongCommand, wrapInBlockquoteCommand, wrapInHeadingCommand,
} from "@milkdown/kit/preset/commonmark";
import { insertTableCommand, toggleStrikethroughCommand } from "@milkdown/kit/preset/gfm";
import type { ActionId, ActionOptions } from "./toolbar";

export function richAction(ctx: Ctx, id: ActionId, { level = 0, diagram }: ActionOptions = {}) {
  const view = ctx.get(editorViewCtx), commands = ctx.get(commandsCtx);
  if (view.composing) return;
  const { state } = view, { selection, schema } = state;
  // Bound a toolbar edit on both sides so typing and the command undo separately.
  view.dispatch(closeHistory(state.tr));
  if (id === "task" || id === "ordered" || id === "bullet") {
    const tr = view.state.tr;
    const type = id === "ordered" ? schema.nodes.ordered_list : schema.nodes.bullet_list;
    const { $from, $to } = selection;
    let listDepth = $from.sharedDepth($to.pos);
    while (listDepth && !["ordered_list", "bullet_list"].includes($from.node(listDepth).type.name)) listDepth--;
    if (listDepth) {
      if ($from.node(listDepth).type !== type) tr.setNodeMarkup($from.before(listDepth), type);
    } else {
      const range = $from.blockRange($to);
      if (!range || !wrapRangeInList(tr, range, type)) return;
    }
    const { from, to } = tr.selection;
    tr.doc.nodesBetween(from, to, (node, pos) => {
      if (node.type !== schema.nodes.list_item) return;
      const checked = id === "task" ? (node.attrs.checked ?? false) : null;
      if (checked !== node.attrs.checked) tr.setNodeMarkup(pos, undefined, { ...node.attrs, checked });
    });
    view.dispatch(tr.scrollIntoView());
  } else if (id === "heading") {
    if (level) commands.call(wrapInHeadingCommand.key, level);
    else commands.call(setBlockTypeCommand.key, { nodeType: paragraphSchema.type(ctx) });
  } else if (id === "table") {
    commands.call(insertTableCommand.key, { row: 2, col: 2 });
  } else if ((id === "mermaid" && diagram) || id === "math" || (id === "code-block" && !selection.empty)) {
    const language = id === "math" ? "LaTeX" : id === "mermaid" ? "mermaid" : "";
    const selected = state.doc.textBetween(selection.from, selection.to, "\n");
    const value = diagram || selected || (id === "math" ? "x = y" : "代码");
    const block = codeBlockSchema.type(ctx).create({ language }, schema.text(value));
    view.dispatch(view.state.tr.replaceSelectionWith(block).scrollIntoView());
  } else {
    const simple = { bold: toggleStrongCommand, italic: toggleEmphasisCommand, strike: toggleStrikethroughCommand,
      "inline-code": toggleInlineCodeCommand, "code-block": createCodeBlockCommand, quote: wrapInBlockquoteCommand, "horizontal-rule": insertHrCommand };
    if (id in simple) commands.call(simple[id as keyof typeof simple].key);
  }
  view.dispatch(closeHistory(view.state.tr));
  view.focus();
}
