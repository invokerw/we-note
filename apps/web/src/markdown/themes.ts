export const markdownThemes = [
  { id: "clean", name: "简洁" },
  { id: "paper", name: "纸张" },
  { id: "developer", name: "开发者" },
] as const;
export type MarkdownTheme = (typeof markdownThemes)[number]["id"];

export function normalizeMarkdownTheme(value: unknown): MarkdownTheme {
  return markdownThemes.find(theme => theme.id === value)?.id ?? "clean";
}
