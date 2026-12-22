import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { matchTags, tagTree, type TagHit, type TagNode } from "./tags";
import "./tags.css";

export type TagSource = {
  list(): Promise<TagNode[]>;
  search(tags: string[], q: string): Promise<TagHit[]>;
  dispose?(): void;
  local?: boolean;
};

type LocalCommand = <T>(vault: string, action: string, args: Record<string, unknown>) => Promise<T>;
type Cache = Map<string, { hash: string; tags: string[] }>;

// The cache belongs to one window and one readable scope. A change of scope
// discards the entire map. Reuse only identical files within the same scope.
export function useLocalTags(
  scope: string,
  vault: string,
  local: LocalCommand,
  files: Record<string, string>,
  readable: string[],
) {
  const cache = useMemo<Cache>(() => new Map(), [scope]);
  const paths = useMemo(() => new Map(readable.map((path) => [path, files[path]])), [files, readable]);
  return useMemo<TagSource>(() => {
    let pending: Promise<Map<string, string[]>> | undefined;
    let worker: Worker | undefined;
    let cancel: (() => void) | undefined;
    let disposed = false;
    async function index() {
      disposed = false;
      const result = new Map<string, string[]>();
      const changes: string[] = [];
      for (const path of cache.keys()) if (!paths.has(path)) cache.delete(path);
      for (const [path, hash] of paths) {
        const hit = cache.get(path);
        if (hit?.hash === hash) result.set(path, hit.tags);
        else changes.push(path);
      }
      if (!changes.length) return result;
      let parser: Worker | undefined;
      try {
        for (let i = 0; i < changes.length; i += 4) {
          const batch = changes.slice(i, i + 4);
          const docs = await Promise.all(
            batch.map((path) => local<{ text: string; hash: string }>(vault, "read", { path })),
          );
          if (disposed || docs.some((doc, j) => doc.hash !== paths.get(batch[j]))) throw Error("笔记已变化");
          parser ??= new Worker(new URL("./tagIndex.worker.ts", import.meta.url), { type: "module" });
          worker = parser;
          const parsed = await new Promise<string[][]>((resolve, reject) => {
            cancel = () => reject(Error("已取消"));
            worker!.onmessage = (e) => resolve(e.data);
            worker!.onerror = () => reject(Error("解析失败"));
            worker!.postMessage(docs.map((d) => d.text));
          });
          if (disposed) throw Error("已取消");
          batch.forEach((path, j) => {
            cache.set(path, { hash: docs[j].hash, tags: parsed[j] });
            result.set(path, parsed[j]);
          });
        }
        return result;
      } finally {
        parser?.terminate();
        cancel = undefined;
      }
    }
    function load() {
      return (pending ??= index().catch((e) => {
        pending = undefined;
        throw e;
      }));
    }
    return {
      local: true,
      dispose() {
        disposed = true;
        worker?.terminate();
        cancel?.();
        pending = undefined;
      },
      async list() {
        return tagTree((await load()).values());
      },
      async search(wanted, q) {
        const hits: TagHit[] = [];
        for (const [path, names] of await load()) {
          const tags = matchTags(names, wanted);
          if (tags.length) hits.push({ path, tags });
        }
        if (!q || !hits.length || disposed) return hits;
        const body = new Set(
          await local<string[]>(vault, "search_notes", { query: q, paths: hits.map((h) => h.path) }),
        );
        return hits.filter((h) => body.has(h.path) || h.path.toLowerCase().includes(q.toLowerCase()));
      },
    };
  }, [cache, paths, local, vault]);
}

type Library = {
  source: TagSource;
  scope: string;
  nodes?: TagNode[];
  error?: string;
  ensure(): void;
  retry(): void;
  open(name: string): void;
  dirty: boolean;
};
const Tags = createContext<Library | null>(null);
export const useTags = () => useContext(Tags);

export function TagLibrary({
  source,
  scope,
  dirty,
  open,
  children,
}: Pick<Library, "scope" | "dirty" | "open"> & { source?: TagSource; children: ReactNode }) {
  const [requested, request] = useState(false);
  const [attempt, retry] = useState(0);
  const [state, setState] = useState<{ source: TagSource; nodes?: TagNode[]; error?: string }>();
  const ensure = useCallback(() => request(true), []);
  useEffect(() => () => source?.dispose?.(), [source]);
  useEffect(() => {
    if (!source || !requested) return;
    let live = true;
    source.list().then(
      (nodes) => {
        if (live) setState({ source, nodes });
      },
      () => {
        if (live) setState({ source, error: tagError(source) });
      },
    );
    return () => {
      live = false;
    };
  }, [source, requested, attempt]);
  const current = state?.source === source ? state : undefined;
  return (
    <Tags.Provider
      value={
        source
          ? {
              source,
              scope,
              dirty,
              open,
              ensure,
              nodes: current?.nodes,
              error: current?.error,
              retry() {
                setState(undefined);
                retry((n) => n + 1);
              },
            }
          : null
      }
    >
      {children}
    </Tags.Provider>
  );
}

export function tagError(source: TagSource) {
  return source.local ? "部分笔记未能读取" : "无法读取标签，请检查连接后重试";
}
