import type { Root } from "mdast";
import { SKIP, visit } from "unist-util-visit";

export type TagNode = { key: string; name: string; count: number };
export type TagHit = { path: string; tags: string[] };
export type TagRange = { start: number; end: number; name: string };
export const tagKey = (name: string) => name.normalize("NFC").toLowerCase();
export const validTag = (name: string) =>
  /^[\p{L}\p{N}_][\p{L}\p{M}\p{N}_-]*$/u.test(name) && !/^\p{N}+$/u.test(name);

export const boundary = /[\s，。！？、：；(（[【{「『“‘"'《〈]/u;
// Consume the whole path so a slash invalidates the tag, including its prefix.
export const tagTokens = /#([\p{L}\p{M}\p{N}_/-]+)/gu;

// Inline HTML can span several adjacent text and formatting nodes.
export function trackInlineHTML(html: string[], raw: string) {
  const match = /^<(\/?)([a-zA-Z][\w-]*)(?:\s[^>]*)?>$/.exec(raw);
  if (!match) return;
  const name = match[2].toLowerCase();
  if (match[1]) {
    const at = html.lastIndexOf(name);
    if (at >= 0) html.length = at;
  } else if (
    !raw.endsWith("/>") &&
    !/^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/.test(name)
  ) {
    html.push(name);
  }
}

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
      trackInlineHTML(html, node.value);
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
export function tagList(notes: Iterable<string[]>) {
  const items = new Map<string, TagNode>();
  // indexedTags has already deduplicated each note by canonical key.
  for (const tags of notes) {
    for (const name of tags) {
      const key = tagKey(name);
      const node = items.get(key);
      if (!node) items.set(key, { key, name, count: 1 });
      else {
        if (compareSpelling(name, node.name) < 0) node.name = name;
        node.count++;
      }
    }
  }
  return [...items.values()];
}

export function matchTags(tags: string[], wanted: string[]) {
  const matches = tags.filter((name) => wanted.includes(tagKey(name)));
  return matches.length === wanted.length ? matches : [];
}

export function suggestTags(nodes: TagNode[], term: string) {
  const key = tagKey(term);
  const rank = (s: string) => (s.startsWith(key) ? 0 : 1);
  return nodes
    .filter((t) => t.key.includes(key))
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
    const partial = !!prefix && to === input.length && !name;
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
