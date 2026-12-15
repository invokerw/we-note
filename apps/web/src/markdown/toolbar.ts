export const markdownToolbarGroups = [
  { label: "文字", actions: [
    { id: "bold", label: "加粗" }, { id: "italic", label: "斜体" }, { id: "strike", label: "删除线" },
  ] },
  { label: "段落", actions: [
    { id: "heading", label: "标题" }, { id: "quote", label: "引用" }, { id: "bullet", label: "无序列表" },
    { id: "ordered", label: "有序列表" }, { id: "task", label: "任务列表" },
  ] },
  { label: "插入", actions: [
    { id: "link", label: "链接" }, { id: "image", label: "插入图片" }, { id: "inline-code", label: "行内代码" },
    { id: "code-block", label: "代码块" }, { id: "table", label: "表格" },
  ] },
] as const;

export const markdownToolbarMoreActions = [
  { id: "horizontal-rule", label: "分隔线" }, { id: "math", label: "块公式" }, { id: "mermaid", label: "Mermaid 图表" },
] as const;

export type ToolbarAction = (typeof markdownToolbarGroups)[number]["actions"][number] | (typeof markdownToolbarMoreActions)[number];
export type ActionOptions = { level?: number; diagram?: string };
export type ActionId = ToolbarAction["id"];

export function visibleAction(id: ActionId, width: number, touch: boolean) {
  if (width >= (touch ? 820 : 640)) return true;
  if (width >= (touch ? 580 : 510)) return markdownToolbarGroups.slice(0, 2).some(group => group.actions.some(action => action.id === id));
  return id === "bold" || (id === "heading" && width >= 260) || (id === "task" && width >= 330);
}

export const delimiters = { bold: "**", italic: "*", strike: "~~", "inline-code": "`" } as const;
export type MarkId = keyof typeof delimiters;

export const prefixes = { quote: "> ", bullet: "- ", ordered: "1. ", task: "- [ ] " } as const;
const list = /^(?:[-+*]|\d+[.)])[ \t]+(?:\[[ xX]\][ \t]+)?/;
export function sourceLineChanges(lines: { from: number; text: string }[], prefix: string) {
  const heading = !prefix || /^#{1,6} $/.test(prefix);
  const items = lines
    .filter((line) => lines.length === 1 || line.text.trim())
    .map((line, index) => {
      const indent = line.text.match(/^[ \t]*/)![0].length;
      const text = line.text.slice(indent);
      const pattern =
        heading
          ? /^#{1,6}(?:[ \t]+|$)/
          : prefix === "> "
            ? /^> ?/
            : list;
      const old = text.match(pattern)?.[0] ?? "";
      const insert = prefix === "1. " ? (index + 1) + ". " : prefix;
      const same = prefix === "- [ ] " ? /\[[ xX]\]/.test(old) : prefix === "1. " ? /^\d+[.)] $/.test(old) : old === insert;
      return { from: line.from + indent, old, same, insert };
    });
  const remove = !heading && items.every((item) => item.same);
  return items
    .filter((item) => remove || !item.same)
    .map(({ from, old, insert }) => ({
      from,
      to: from + old.length,
      insert: remove ? "" : insert,
    }));
}

export function sourceBlock(id: ActionId, selected: string, before: string, after: string, diagram?: string) {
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
  const prefix = before ? "\n".repeat(2 - (before.match(/\n*$/)![0].length)) : "";
  const suffix = after ? "\n".repeat(2 - (after.match(/^\n*/)![0].length)) : "";
  const [block, field] = sample, offset = field ? block.indexOf(field) : block.length;
  return { insert: prefix + block + suffix, offset: prefix.length + offset, length: field.length };
}
