import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { matchTags, tagList, tagKey, type TagHit, type TagNode } from "./tags";
import { snippet, type QuickHit, type QuickSource } from "./quickSearch";
import "./tags.css";

export type TagSource = {
  quick: QuickSource;
  list(): Promise<TagNode[]>;
  search(tags: string[], q: string): Promise<TagHit[]>;
  dispose?(): void;
  local?: boolean;
};

type LocalCommand = <T>(vault: string, action: string, args: Record<string, unknown>) => Promise<T>;
type IndexEntry = { tags: string[]; headings: string[]; mind?: string[] };
type Cache = Map<string, IndexEntry & { hash: string }>;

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
    const jobs = new Set<() => void>();
    let disposed = false;
    async function index(signal?: AbortSignal, includeMind = false) {
      disposed = false;
      const result = new Map<string, string[]>();
      const changes: string[] = [];
      for (const path of cache.keys()) if (!paths.has(path)) cache.delete(path);
      for (const [path, hash] of paths) {
        if (!/\.md$/i.test(path) && !(includeMind && /\.mind\.json$/i.test(path))) continue;
        const hit = cache.get(path);
        if (hit?.hash === hash) result.set(path, hit.tags);
        else changes.push(path);
      }
      if (!changes.length) return result;
      let parser: Worker | undefined;
      let rejectJob: ((reason: Error) => void) | undefined;
      const cancel = () => {
        parser?.terminate();
        rejectJob?.(Error("已取消"));
      };
      jobs.add(cancel);
      signal?.addEventListener("abort", cancel);
      try {
        for (let i = 0; i < changes.length; i += 4) {
          const batch = changes.slice(i, i + 4);
          const docs = await Promise.all(
            batch.map((path) =>
              local<{ text: string; hash: string }>(vault, "read", { path, for_index: true }),
            ),
          );
          signal?.throwIfAborted();
          if (disposed || docs.some((doc, j) => doc.hash !== paths.get(batch[j])))
            throw Error("笔记已变化");
          parser ??= new Worker(new URL("./tagIndex.worker.ts", import.meta.url), { type: "module" });
          const worker = parser;
          const parsed = await new Promise<IndexEntry[]>((resolve, reject) => {
            rejectJob = reject;
            worker.onmessage = (e) => resolve(e.data);
            worker.onerror = () => reject(Error("解析失败"));
            worker.postMessage(docs.map((d, j) => ({ text: d.text, path: batch[j] })));
          });
          signal?.throwIfAborted();
          if (disposed) throw Error("已取消");
          batch.forEach((path, j) => {
            cache.set(path, { hash: docs[j].hash, ...parsed[j] });
            result.set(path, parsed[j].tags);
          });
        }
        return result;
      } finally {
        parser?.terminate();
        signal?.removeEventListener("abort", cancel);
        jobs.delete(cancel);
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
        jobs.forEach((cancel) => cancel());
        pending = undefined;
      },
      async quick({ q, required }, signal, preview) {
        const hits: QuickHit[] = [];
        const term = q.toLowerCase();
        const found = (path: string): QuickHit => ({
          path,
          file_id: path,
          version_id: files[path],
          tags: cache.get(path)?.tags ?? [],
        });
        if (preview) {
          for (let i = 0; i < preview.length; i += 4) {
            signal.throwIfAborted();
            await Promise.all(
              preview.slice(i, i + 4).map(async (file) => {
                const { path } = file;
                if (!paths.has(path) || files[path] !== file.version) throw Error("笔记已变化");
                const doc = await local<{ text: string; hash: string }>(vault, "read", { path });
                if (disposed || doc.hash !== file.version) throw Error("笔记已变化");
                const text = /\.mind\.json$/i.test(path)
                  ? (cache.get(path)?.mind?.find((s) => s.toLowerCase().includes(term)) ?? "")
                  : doc.text;
                hits.push({ ...found(path), snippet: snippet(text, q) });
              }),
            );
          }
          return hits;
        }
        await index(signal, !!term && !required.length);
        signal.throwIfAborted();
        const candidates = readable.filter(
          (path) => !required.length || matchTags(cache.get(path)?.tags ?? [], required).length,
        );
        if (!term) return candidates.filter((path) => cache.get(path)?.tags.length).map(found);
        const scan = candidates.filter((path) => !/\.(mind\.json|xmind)$/i.test(path));
        const body = new Set<string>();
        // The native task runs on a blocking worker. Bound each call so that
        // typing a new query can stop a long disk scan between batches.
        for (let i = 0; i < scan.length; i += 64) {
          signal.throwIfAborted();
          const batch = await local<string[]>(vault, "search_notes", {
            query: q,
            paths: scan.slice(i, i + 64),
          });
          for (const path of batch) body.add(path);
        }
        const key = tagKey(q);
        for (const path of candidates) {
          const doc = cache.get(path);
          const heading = doc?.headings.find((title) => title.toLowerCase().includes(term));
          const source = body.has(path) || doc?.mind?.some((s) => s.toLowerCase().includes(term));
          if (heading || source || required.length || doc?.tags.some((t) => tagKey(t) === key))
            hits.push({ ...found(path), heading, body: source });
        }
        return hits;
      },
      async list() {
        return tagList((await load()).values());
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
  }, [cache, paths, local, vault, files, readable]);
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
