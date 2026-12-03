import {
  containsEntry,
  entryName,
  isFolder,
  parentFolder,
} from "./entryPaths.ts";
import { isMindMap, mindSuffix } from "./plugins/mindFile.ts";

export type BatchOp = "move" | "copy" | "delete" | "mkdir";
export type Versions = Record<string, string>;
export type Source = { source: string; expected: Versions };
export type BatchItem = Source & {
  key: string;
  destination: string;
  shares?: string;
  confirm_exposure?: boolean;
  serverVersions?: boolean;
  identities?: Versions;
};
export type BatchResult = Pick<BatchItem, "key" | "source" | "destination"> & {
  versions: Versions;
  serverVersions?: boolean;
  completed_syncs?: number;
  identities?: Versions;
  error?: string;
};
export type Plan = Source & {
  destination: string;
  conflict?: boolean;
  skip?: string;
  invalid?: string;
};
export const normalized = (path: string) =>
  path.normalize("NFC").toUpperCase().toLowerCase();
export function foldersOf(paths: Iterable<string>) {
  const folders = new Set([""]);
  for (const path of paths) {
    let dir = isFolder(path) ? path : parentFolder(path);
    while (dir && !folders.has(dir)) {
      folders.add(dir);
      dir = parentFolder(dir);
    }
  }
  return folders;
}
export function roots(paths: Iterable<string>) {
  const all = new Set(paths);
  return [...all].filter((path) => {
    if (!path) return false;
    for (let dir = parentFolder(path); dir; dir = parentFolder(dir))
      if (all.has(dir)) return false;
    return true;
  });
}
export function range(rows: string[], anchor: string, end: string) {
  const a = rows.indexOf(anchor),
    b = rows.indexOf(end);
  return a < 0 || b < 0
    ? [end]
    : rows.slice(Math.min(a, b), Math.max(a, b) + 1);
}
export function snapshot(
  paths: Iterable<string>,
  revisions: Versions,
): Source[] {
  const sources = roots(paths);
  const byRoot = new Map(
    sources.map((source) => [
      source,
      { source, expected: Object.create(null) as Versions },
    ]),
  );
  for (const [path, version] of Object.entries(revisions)) {
    let root = path;
    while (root && !byRoot.has(root)) root = parentFolder(root);
    if (root) byRoot.get(root)!.expected[path] = version;
  }
  return [...byRoot.values()].map((s) => ({
    ...s,
    expected: { ...s.expected },
  }));
}
export function planBatch(
  op: BatchOp,
  sources: Source[],
  dir: string,
  paths: string[],
): Plan[] {
  const occupied = new Set(
    [...paths, ...foldersOf(paths)].map((p) =>
      normalized(p.replace(/\/$/, "")),
    ),
  );
  const folderKey = normalized(dir);
  return sources.map((s) => {
    const name = entryName(s.source),
      folder = isFolder(s.source),
      suffix = folder ? "/" : "";
    const to = (n: string) => dir + n + suffix;
    if (op === "delete") return { ...s, destination: "" };
    if (folder && containsEntry(normalized(s.source), folderKey))
      return { ...s, destination: to(name), invalid: "不能放入自身或子目录" };
    if (op === "move" && normalized(parentFolder(s.source)) === folderKey)
      return { ...s, destination: s.source, skip: "已在此处" };
    const extension = folder
      ? -1
      : isMindMap(name)
        ? name.length - mindSuffix.length
        : name.lastIndexOf(".");
    const split = extension > 0 ? extension : name.length;
    let target = dir + name,
      number = 1;
    while (occupied.has(normalized(target)))
      target = `${dir}${name.slice(0, split)} (${++number})${name.slice(split)}`;
    occupied.add(normalized(target));
    return { ...s, destination: target + suffix, conflict: number > 1 };
  });
}
