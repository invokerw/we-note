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
