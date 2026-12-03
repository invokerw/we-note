import { entryName, parentFolder } from "./entryPaths";
export { containsEntry, entryName, isFolder, parentFolder } from "./entryPaths";
import type { BatchItem, BatchOp, BatchResult } from "./batchEntries";
import { isMindMap, mindSuffix } from "./plugins/mindFile";
import type { MarkdownIO } from "./markdown/Markdown";
import { type ExportFile } from "./plugins/archive";

export const marker = ".wenote-folder.json";
const markerBytes = new TextEncoder().encode('{"wenote":"directory","version":1}');
// Match both name and content so existing user-authored JSON remains visible.
export function entryPath(path: string, hash?: string) {
  return path.endsWith("/" + marker) &&
    hash ===
      "sha256:62837e3e3cc858e7102d86bce9f026008296ae23e621644486d155744e372496"
    ? parentFolder(path)
    : path;
}
export type Change = "move" | "copy" | "delete";
export type EntryIO = {
  revisions: Record<string, string>;
  identities?: Record<string,string>;
  prepareBatch?: (op: BatchOp, item: BatchItem, reverse: boolean) => Promise<BatchItem>;
  batch: (op: BatchOp, items: BatchItem[]) => Promise<BatchResult[]>;
  batchScope: string;
  timeoutPreference?: (duration: number, actionable: boolean) => Promise<number>;
  setFileUndo?: (count: number | null) => Promise<void>;
  local?: { vault: string; completedSyncs: () => Promise<number> };
  draft: () => { path: string; save?: () => Promise<string>; edit: () => void } | undefined;
  write: (path: string, bytes: Uint8Array) => Promise<void>;
  read: (path: string) => Promise<Uint8Array>;
  change: (
    op: Change,
    src: string,
    dst: string,
    expected: Record<string, string>,
  ) => Promise<void>;
  refresh: () => Promise<void>;
  openCreated: (path: string) => Promise<void>;
  output: ExportFile;
  image: MarkdownIO["image"];
  print: (name: string) => void | Promise<void>;
};
export function notifyEntryChange(scope:string) {
  window.dispatchEvent(new CustomEvent('wenote-entry-change', {detail:scope}));
}
export function clearBatchHistory(origin: string, account?: string) {
  for (const key of Object.keys(sessionStorage)) {
    const match = /^wenote-(?:batch|last-move):(\[.*\])$/.exec(key);
    if (!match) continue;
    try {
      const [site, owner] = JSON.parse(match[1]);
      if (site === origin && (!account || owner === account)) sessionStorage.removeItem(key);
    } catch { /* Ignore unrelated or obsolete keys. */ }
  }
}
export const formats = {
  Markdown: "未命名.md",
  思维导图: "未命名.mind.json",
  新建文件夹: "新建文件夹",
} as const;
export type Format = keyof typeof formats;
export async function newContent(path: string) {
  if (path.endsWith("/" + marker)) return markerBytes;
  if (isMindMap(path)) {
    const { default: MindElixir } = await import("mind-elixir");
    return new TextEncoder().encode(JSON.stringify(MindElixir.new(entryName(path).slice(0, -mindSuffix.length) || "中心主题")));
  }
  return new Uint8Array();
}
