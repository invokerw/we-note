import type { Root } from "mdast";
import { SKIP, visit } from "unist-util-visit";

export type TagNode = { key: string; name: string; count: number; directCount: number };
export type TagHit = { path: string; tags: string[] };
export type TagRange = { start: number; end: number; name: string };
export const tagKey = (name: string) => name.normalize("NFC").toLowerCase();
export const validTag = (name: string) =>
  /^[\p{L}\p{N}_][\p{L}\p{M}\p{N}_-]*(?:\/[\p{L}\p{N}_][\p{L}\p{M}\p{N}_-]*)*$/u.test(name) &&
  !/^\p{N}+(?:\/|$)/u.test(name);

export const boundary = /[\s，。！？、：；(（[【{「『“‘"'《〈]/u;
export const tagTokens = /#([\p{L}\p{M}\p{N}_/-]+)/gu;

// mdast offsets exclude a leading BOM. Read the original spans rather than
// node.value so that a backslash escape cannot turn into a real tag.
export function bodyTags(source: string, tree: Root): TagRange[] {
  const ranges: TagRange[] = [];
  if (!source.includes("#")) return ranges;
  const bom = Number(source.startsWith("\ufeff"));
  const ignore = source.matchAll(/\[\[[^\[\]\n]*\]\]/g);
  const tokens = source.matchAll(tagTokens);
  let excluded = ignore.next().value,
    token = tokens.next().value;
  const html: string[] = [];
  visit(tree, (node, index) => {
    if (node.type === "link" || node.type === "linkReference") return SKIP;
    if (["heading", "paragraph", "tableCell"].includes(node.type)) html.length = 0;
    if (node.type === "html") {
      const match = /^<(\/?)([a-zA-Z][\w-]*)(?:\s[^>]*)?>$/.exec(node.value);
      if (!match) return;
      const name = match[2].toLowerCase();
      if (match[1]) {
        const at = html.lastIndexOf(name);
        if (at >= 0) html.length = at;
      } else if (
        !node.value.endsWith("/>") &&
        !/^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/.test(name)
      ) {
        html.push(name);
      }
      return;
    }
    if (node.type !== "text" || !node.position || html.length) return;
    const offset = node.position.start.offset! + bom;
    while (token && token.index < node.position.end.offset! + bom) {
      const match = token,
        start = match.index;
      token = tokens.next().value;
      if (start < offset) continue;
      while (excluded && excluded.index + excluded[0].length <= start) excluded = ignore.next().value;
      if (excluded && excluded.index <= start) continue;
      if (!(index === 0 && start === offset) && !boundary.test(source[start - 1])) continue;
      if (validTag(match[1])) ranges.push({ start, end: start + match[0].length, name: match[1] });
    }
  });
  return ranges;
}

export function noteTags(declared: unknown, ranges: TagRange[], forIndex = false) {
  const names = new Map<string, string>();
  const add = (name: string) => {
    const key = tagKey(name);
    const existing = names.get(key);
    if (!existing || (forIndex && compareSpelling(name, existing) < 0)) names.set(key, name);
  };
  const values = Array.isArray(declared)
    ? declared
    : typeof declared === "string"
      ? declared.split(/[,\s]+/)
      : [];
  for (const value of values) {
    if (typeof value !== "string") continue;
    const name = value.replace(/^#/, "");
    if (validTag(name)) add(name);
  }
  for (const { name } of ranges) add(name);
  return [...names.values()];
}

// UTF-8 byte order agrees with Unicode scalar order, including astral letters.
function compareSpelling(a: string, b: string) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a.codePointAt(i) !== b.codePointAt(i)) return a.codePointAt(i)! - b.codePointAt(i)!;
  }
  return a.length - b.length;
}
export function tagTree(notes: Iterable<string[]>) {
  const tree = new Map<string, TagNode>();
  for (const tags of notes) {
    const seen = new Set<string>();
    for (const tag of tags) {
      for (let end = tag.length; end > 0; end = tag.lastIndexOf("/", end - 1)) {
        const name = tag.slice(0, end),
          key = tagKey(name);
        const node = tree.get(key) ?? { key, name, count: 0, directCount: 0 };
        if (compareSpelling(name, node.name) < 0) node.name = name;
        if (!seen.has(key)) node.count++;
        if (end === tag.length) node.directCount++;
        tree.set(key, node);
        seen.add(key);
      }
    }
  }
  return [...tree.values()];
}

export function matchTags(tags: string[], wanted: string[]) {
  const found = new Set<string>(),
    direct: string[] = [],
    nested: string[] = [];
  for (const name of tags) {
    const key = tagKey(name);
    let matches = false;
    for (const t of wanted) {
      if (key === t || key.startsWith(t + "/")) {
        found.add(t);
        matches = true;
      }
    }
    if (matches) (wanted.includes(key) ? direct : nested).push(name);
  }
  return found.size === wanted.length ? direct.concat(nested) : [];
}

export function suggestTags(nodes: TagNode[], term: string, direct = false) {
  const key = tagKey(term);
  const rank = (s: string) => (s.startsWith(key) ? 0 : s.split("/").some((t) => t.startsWith(key)) ? 1 : 2);
  return nodes
    .filter((t) => (!direct || t.directCount) && t.key.includes(key))
    .sort((a, b) => rank(a.key) - rank(b.key) || b.count - a.count || a.key.localeCompare(b.key, "zh-CN"))
    .slice(0, 8);
}

export function parseSearch(input: string, caret = input.length) {
  const tags: string[] = [];
  let q = "",
    candidate: { from: number; to: number; term: string } | undefined;
  for (const match of input.matchAll(/\S+/g)) {
    const from = match.index,
      to = from + match[0].length;
    const prefix = /^(?:#|tag:#?)/i.exec(match[0]);
    const name = match[0].slice(prefix?.[0].length);
    const complete = !!prefix && validTag(name);
    const partial =
      !!prefix && to === input.length && (!name || (name.endsWith("/") && validTag(name.slice(0, -1))));
    if (!complete && !partial) {
      q = input.slice(from).trimEnd();
      if (!tags.length) q = q.replace(/^\\(?=#|tag:)/i, "");
      break;
    }
    if (caret > from && caret <= to) candidate = { from, to, term: name };
    if (complete && !tags.includes(tagKey(name))) tags.push(tagKey(name));
  }
  return { tags, q, candidate };
}
