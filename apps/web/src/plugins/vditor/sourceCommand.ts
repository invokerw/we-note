import type Vditor from "vditor";
import { delimiters, prefixes, sourceBlock, sourceLineChanges, type ActionId, type ActionOptions, type MarkId } from "../../markdown/toolbar";

// Use Vditor's editing API so its undo history and input callback see toolbar edits.
export function sourceCommand(editor: Vditor, input: HTMLTextAreaElement, id: ActionId, options?: ActionOptions) {
  const { value, selectionStart: from, selectionEnd: to } = input;
  const selected = value.slice(from, to);
  function replace(start: number, end: number, insert: string, offset: number, length: number) {
    input.setSelectionRange(start, end);
    editor.updateValue(insert);
    input.setSelectionRange(start + offset, start + offset + length);
    editor.focus();
  }
  if (id in delimiters) {
    const mark = delimiters[id as MarkId];
    if (from >= mark.length && value.slice(from - mark.length, from) === mark && value.startsWith(mark, to)) {
      replace(from - mark.length, to + mark.length, selected, 0, selected.length);
    } else replace(from, to, mark + selected + mark, mark.length, selected.length);
    return;
  }
  if (id === "heading" || id in prefixes) {
    const start = value.slice(0, from).lastIndexOf("\n") + 1;
    const newline = value.indexOf("\n", Math.max(from, to - 1));
    const end = newline < 0 ? value.length : newline;
    const block = value.slice(start, end);
    let cursor = 0;
    const lines = block.split("\n").map(text => {
      const line = { text, from: cursor };
      cursor += text.length + 1;
      return line;
    });
    const level = options?.level;
    const prefix = id === "heading" ? (level ? "#".repeat(level) + " " : "") : prefixes[id as keyof typeof prefixes];
    cursor = 0;
    let next = "";
    for (const change of sourceLineChanges(lines, prefix)) {
      next += block.slice(cursor, change.from) + change.insert;
      cursor = change.to;
    }
    next += block.slice(cursor);
    replace(start, end, next, 0, next.length);
    return;
  }
  const block = sourceBlock(id, selected, value.slice(Math.max(0, from - 2), from), value.slice(to, to + 2), options?.diagram);
  if (block) replace(from, to, block.insert, block.offset, block.length);
}
