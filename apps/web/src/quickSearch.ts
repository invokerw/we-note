import { matchTags, parseSearch, suggestTags, tagKey, tagList } from "./tags.ts";

export type QuickFile = { id: string; path: string; version: string; locked: boolean; star: boolean };
export type QuickHit = {
  path: string;
  file_id: string;
  version_id: string;
  tags: string[];
  heading?: string;
  body?: boolean;
  snippet?: string;
};
export type QuickQuery = ReturnType<typeof quickQuery>;
export type QuickSource = (
  query: QuickQuery,
  signal: AbortSignal,
  preview?: QuickFile[],
) => Promise<QuickHit[]>;
export type QuickRow = {
  file: QuickFile;
  rank: number;
  kind: "name" | "path" | "tag" | "heading" | "body" | "recent" | "star";
  label: string;
};

export function quickQuery(raw: string) {
  const parsed = parseSearch(raw);
  // The final unfinished tag is a choice among notes matching the preceding tags.
  const required = parsed.candidate ? parseSearch(raw.slice(0, parsed.candidate.from)).tags : parsed.tags;
  return { ...parsed, required };
}
export function quickChoices({ candidate, required }: QuickQuery, hits: QuickHit[]) {
  if (!candidate) return;
  const notes = hits.filter((h) => !required.length || matchTags(h.tags, required).length);
  const nodes = tagList(notes.map((h) => h.tags));
  if (nodes.some((t) => t.key === tagKey(candidate.term))) return;
  return suggestTags(
    nodes.filter((t) => !required.includes(t.key)),
    candidate.term,
  );
}
const paths = new Intl.Collator("zh-CN", { numeric: true });
function matchRank(value: string, q: string) {
  if (value === q) return 0;
  if (value.replace(/(?:\.mind\.json|\.[^./]+)$/, "") === q) return 1;
  return value.startsWith(q) ? 2 : value.includes(q) ? 3 : -1;
}
export function quickResults(
  state: { files: QuickFile[]; current: string; recent: string[] },
  query: QuickQuery,
  hits: QuickHit[] | null,
  content: boolean,
) {
  const { tags } = query,
    q = query.q.toLowerCase(),
    pathQuery = q.includes("/");
  const tagTerm = tagKey(query.q);
  const byPath = new Map(hits?.map((h) => [h.path, h]));
  const rows: QuickRow[] = [];
  const time = new Map(state.recent.map((id, i) => [id, i]));
  const recent = (f: QuickFile) => time.get(f.id) ?? Infinity;
  const empty = !q && !tags.length && !query.candidate;
  if (!hits && (tags.length || query.candidate || content)) return rows;
  for (const file of state.files) {
    if (file.path.endsWith("/")) continue;
    if (empty) {
      if (file.locked || file.path === state.current) continue;
      if (time.has(file.id)) rows.push({ file, rank: 0, kind: "recent", label: "最近打开" });
      else if (file.star) rows.push({ file, rank: 1, kind: "star", label: "加星" });
      continue;
    }
    const hit = file.locked ? undefined : byPath.get(file.path);
    const matched = tags.length ? matchTags(hit?.tags ?? [], tags) : [];
    if (tags.length && !matched.length) continue;
    if (!q) {
      if (matched.length)
        rows.push({ file, rank: 0, kind: "tag", label: matched.map((t) => "#" + t).join(" ") });
      continue;
    }
    const path = file.path.toLowerCase();
    if (!content) {
      const rank = matchRank(pathQuery ? path : path.slice(path.lastIndexOf("/") + 1), q);
      if (rank >= 0 && (!file.locked || !pathQuery)) {
        rows.push({ file, rank, kind: pathQuery ? "path" : "name", label: pathQuery ? "路径" : "笔记名" });
        continue;
      }
      const tag = hit?.tags.find((t) => tagKey(t) === tagTerm);
      if (tag) {
        rows.push({ file, rank: 4, kind: "tag", label: "#" + tag });
        continue;
      }
    }
    if (hit?.heading) rows.push({ file, rank: 5, kind: "heading", label: "§ " + hit.heading });
    else if (hit?.body) rows.push({ file, rank: 6, kind: "body", label: "正文" });
    else if (hits && !content && !file.locked && path.includes(q))
      rows.push({ file, rank: 7, kind: "path", label: "路径" });
  }
  rows.sort(
    (a, b) =>
      a.rank - b.rank ||
      recent(a.file) - recent(b.file) ||
      Number(b.file.star) - Number(a.file.star) ||
      paths.compare(a.file.path, b.file.path) ||
      (a.file.path < b.file.path ? -1 : a.file.path > b.file.path ? 1 : 0),
  );
  return empty ? rows.slice(0, 8) : rows;
}

export function snippet(text: string, term: string) {
  const at = text.toLowerCase().indexOf(term.toLowerCase());
  if (at < 0) return;
  const end = at + term.length;
  const left = Array.from(text.slice(Math.max(0, at - 50), at))
    .slice(-24)
    .join("");
  const right = Array.from(text.slice(end, end + 50))
    .slice(0, 24)
    .join("");
  return (
    (at > left.length ? "…" : "") +
    left +
    text.slice(at, end) +
    right +
    (end + right.length < text.length ? "…" : "")
  );
}

// Match the fields offered by mindSurface without executing the mind editor or plugins.
export function mindFields(data: unknown) {
  const fields: string[] = [];
  const add = (s: unknown) => {
    if (typeof s === "string" && s) fields.push(s);
  };
  const items = (value: unknown) => (Array.isArray(value) ? value : []);
  if (!data || typeof data !== "object" || !("nodeData" in data)) return fields;
  const stack = [data.nodeData];
  while (stack.length) {
    const node = stack.pop() as Record<string, unknown> | undefined;
    if (!node) continue;
    add(node.topic);
    add(node.note);
    for (const tag of items(node.tags)) add(typeof tag === "string" ? tag : tag?.text);
    const children = items(node.children);
    for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
  }
  for (const key of ["summaries", "arrows"])
    for (const item of items((data as Record<string, unknown>)[key])) add(item?.label);
  return fields;
}
