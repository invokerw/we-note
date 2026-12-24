import { useEffect, useState, useMemo } from "react";
import {
  quickChoices,
  quickQuery,
  quickResults,
  type QuickFile,
  type QuickHit,
  type QuickSource,
} from "./quickSearch";

export const pageSize = 20;
type Options = {
  files: QuickFile[];
  current: string;
  recent: string[];
  text: string;
  source: QuickSource;
  content: boolean;
  limit: number;
};

// Scope and version changes replace the source. Key the response by request
// object so even an A → B → A edit cannot revive an old result or snippet.
export function useQuickResults({ files, current, recent, text, source, content, limit }: Options) {
  const [attempt, again] = useState(0);
  const request = useMemo(() => ({ query: quickQuery(text), source, attempt }), [text, source, attempt]);
  const { query } = request;
  const empty = !text.trim();
  const [response, receive] = useState<{ request: typeof request; hits?: QuickHit[] }>();
  const answered = response?.request === request;
  const pending = !empty && !answered;
  const failed = !empty && answered && !response.hits;
  useEffect(() => {
    if (empty) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      source(query, controller.signal).then(
        (hits) => {
          if (!controller.signal.aborted) receive({ request, hits });
        },
        () => {
          if (!controller.signal.aborted) receive({ request });
        },
      );
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [request]);
  const hits = useMemo(() => {
    if (!answered || !response.hits) return null;
    const allowed = new Map(files.map((f) => [f.path, f]));
    return response.hits.filter((h) => {
      const f = allowed.get(h.path);
      return f && !f.locked && f.id === h.file_id && f.version === h.version_id;
    });
  }, [answered, response, files]);
  const choices = useMemo(() => (hits ? quickChoices(query, hits) : undefined), [hits, query]);
  const rows = useMemo(
    () => (choices ? [] : quickResults({ files, recent, current }, query, hits, content && !!query.q)),
    [files, current, recent, query, hits, content, choices],
  );

  // Keep page requests separate so scrolling never re-downloads earlier pages.
  const [preview, display] = useState<{
    request: typeof request;
    snippets: Map<string, string>;
    error?: boolean;
  }>();
  const snippets = preview?.request === request ? preview.snippets : undefined;
  const previewFailed = preview?.request === request && preview.error;
  const need = rows
    .slice(0, limit)
    .filter((r) => r.kind === "body" && !snippets?.has(r.file.id))
    .slice(0, pageSize)
    .map((r) => r.file);
  const previewKey = JSON.stringify(need.map((f) => [f.id, f.version]));
  useEffect(() => {
    if (!need.length || previewFailed) return;
    const controller = new AbortController();
    void source(query, controller.signal, need)
      .then((values) => {
        if (controller.signal.aborted) return;
        const next = new Map(snippets);
        for (const file of need) {
          const hit = values.find(
            (h) => h.file_id === file.id && h.path === file.path && h.version_id === file.version,
          );
          if (!hit?.snippet) throw Error("笔记已变化");
          next.set(file.id, hit.snippet);
        }
        display({ request, snippets: next });
      })
      .catch(() => {
        if (!controller.signal.aborted) display({ request, snippets: snippets ?? new Map(), error: true });
      });
    return () => controller.abort();
  }, [request, previewKey, previewFailed]);
  return {
    query,
    empty,
    rows,
    choices,
    pending,
    failed,
    snippets,
    previewFailed,
    retry: () => again((n) => n + 1),
  };
}
