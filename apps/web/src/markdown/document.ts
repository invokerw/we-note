import { bodyTags, noteTags } from "../tags.ts";
import { unified } from "unified";
import remarkParse from "remark-parse";
import gfm from "remark-gfm";
import math from "remark-math";
import frontmatter from "remark-frontmatter";
import { toString } from "mdast-util-to-string";
import { visit } from "unist-util-visit";
import { parse } from "yaml";
import type { Root, PhrasingContent } from "mdast";

export const extensions = [frontmatter, gfm, math];
const parser = unified().use(remarkParse).use(extensions);
export function parseMarkdown(source: string) {
  return parser.parse(source);
}
export function taskCheckChange(source: string, offset: number) {
  const match = /^(?:[-+*]|\d+[.)])\s+\[([ xX])\]/.exec(source.slice(offset));
  if (!match) return;
  const from = offset + match[0].length - 2;
  return { from, to: from + 1, insert: match[1] === " " ? "x" : " " };
}
// Map a preview checkbox to the original list marker only on interaction.
// Skip fenced examples, and decline to edit if the two task counts disagree.
export function taskOffset(source: string, index: number, count: number) {
  const offsets: number[] = [];
  visit(parseMarkdown(source), "listItem", item => {
    if (item.checked != null && item.position) offsets.push(item.position.start.offset!);
  });
  return offsets.length === count ? offsets[index] : undefined;
}
export type Branch = {
  title: string;
  level: number;
  offset: number;
  children: Branch[];
};
function noteProperties(tree: Root) {
  let properties: Record<string, unknown> = {};
  const front = tree.children[0];
  if (front?.type === "yaml") {
    try {
      const value = parse(front.value);
      if (value && typeof value === "object" && !Array.isArray(value))
        properties = JSON.parse(JSON.stringify(value));
    } catch {
      /* Invalid YAML remains editable as source. */
    }
  }
  return properties;
}

export function bodyTagNames(source: string) {
  return new Set(bodyTags(source, parseMarkdown(source)).map(tag => tag.name));
}

export function indexedMarkdown(source: string) {
  const tree = parseMarkdown(source);
  const headings: string[] = [];
  visit(tree, "heading", node => { headings.push(toString(node)); });
  return { tags: noteTags(noteProperties(tree).tags, bodyTags(source, tree), true), headings };
}

export function indexedTags(source: string) {
  return indexedMarkdown(source).tags;
}

export function inspect(source: string) {
  const tree = parser.parse(source),
    outline: Branch[] = [],
    stack: Branch[] = [];
  visit(tree, "heading", (node) => {
    const h = {
      title: toString(node),
      level: node.depth,
      offset: node.position!.start.offset!,
      children: [],
    };
    while (stack.length && stack.at(-1)!.level >= h.level) stack.pop();
    (stack.at(-1)?.children ?? outline).push(h);
    stack.push(h);
  });
  const properties = noteProperties(tree);
  const tags = noteTags(properties.tags, bodyTags(source, tree));
  // Resolve reference links and wiki links using the same syntax as the preview.
  noteSyntax()(tree);
  const definitions = new Map<string, string>();
  visit(tree, "definition", node => {
    if (!definitions.has(node.identifier)) definitions.set(node.identifier, node.url);
  });
  const links = new Set<string>();
  visit(tree, node => {
    const href = node.type === "link" ? node.url : node.type === "linkReference" ? definitions.get(node.identifier) : undefined;
    if (!href) return;
    const raw = linkTarget(href);
    if (raw && !/^(?:#|[\w+.-]+:|\/\/)/.test(raw)) links.add(href);
  });
  return { outline, properties, tags, links: [...links] };
}
// Split only preview text nodes. Keep positions on the original tree so task
// checkboxes, heading navigation and source offsets remain unchanged.
export function tagSyntax(source: string) {
  return (tree: Root) => {
    const ranges = new Map(bodyTags(source, tree).map(r => [r.start, r]));
    if (!ranges.size) return;
    const bom = Number(source.startsWith("\ufeff"));
    visit(tree, "text", (node, index, parent) => {
      if (!parent || index === undefined || !node.position || !node.value.includes("#")) return;
      const start = node.position.start.offset! + bom;
      const raw = source.slice(start, node.position.end.offset! + bom);
      let cursor = 0, from = 0, consume = 1;
      const values: PhrasingContent[] = [];
      for (const hash of raw.matchAll(/#/g)) {
        const at = node.value.indexOf("#", cursor);
        if (at < 0) break;
        cursor = at + 1;
        const tag = ranges.get(start + hash.index);
        if (!tag) continue;
        // An underscore-delimited name can be parsed as adjacent emphasis.
        // Consume only siblings wholly covered by the validated source span.
        if (!node.value.startsWith(tag.name, cursor)) {
          while ((parent.children[index + consume]?.position?.end.offset ?? Infinity) + bom <= tag.end) consume++;
          if (consume === 1) continue;
        }
        values.push({ type: "text", value: node.value.slice(from, at) }, {
          type: "link", url: tagHref(tag.name), children: [{ type: "text", value: "#" + tag.name }],
        });
        from = cursor + tag.name.length;
      }
      if (values.length) {
        values.push({ type: "text", value: node.value.slice(from) });
        parent.children.splice(index, consume, ...values);
        return index + values.length;
      }
    });
  };
}
export const tagHref = (name: string) => "#wenote-tag=" + encodeURIComponent(name);

const wikiPrefix = "#wenote-link=";
export function* wikiLinksIn(text: string) {
  for (const match of text.matchAll(/\[\[([^\[\]\n|]+)(?:\|([^\[\]\n]+))?\]\]/g)) {
    const [, target, alias] = match;
    yield {
      from: match.index,
      to: match.index + match[0].length,
      target,
      label: alias ?? target,
      href: wikiPrefix + encodeURIComponent(target),
    };
  }
}
export function linkTarget(href: string) {
  if (!href.startsWith(wikiPrefix)) return href;
  try {
    return decodeURIComponent(href.slice(wikiPrefix.length));
  } catch {
    return href;
  }
}
export function noteSyntax() {
  return (tree: Root) => {
    visit(tree, "blockquote", (node) => {
      const p = node.children[0];
      if (p?.type !== "paragraph") return;
      const t = p.children[0];
      if (t?.type !== "text") return;
      const match = t.value.match(/^\[!([a-z]+)\][ \t]*/i);
      if (match) {
        node.data = {
          hProperties: {
            className: ["callout"],
            "data-kind": match[1].toUpperCase(),
          },
        };
        t.value = t.value.slice(match[0].length);
      }
    });
    visit(tree, "text", (node, index, parent) => {
      if (
        !parent ||
        index === undefined ||
        parent.type === "link" ||
        parent.type === "linkReference"
      )
        return;
      let end = 0;
      const values: PhrasingContent[] = [];
      for (const { from, to, href, label } of wikiLinksIn(node.value)) {
        values.push(
          { type: "text", value: node.value.slice(end, from) },
          {
            type: "link",
            url: href,
            children: [{ type: "text", value: label }],
          },
        );
        end = to;
      }
      if (end) {
        values.push({ type: "text", value: node.value.slice(end) });
        parent.children.splice(index, 1, ...values);
        return index + values.length;
      }
    });
  };
}
export function resolvePath(from: string, raw: string, paths: string[]) {
  const target = raw.split("#")[0].trim();
  if (!target) return from;
  if (/^[\w+.-]+:|^\/\//.test(target)) return;
  let name: string;
  try {
    name = decodeURIComponent(target);
  } catch {
    return;
  }
  if (!/\.[^/]+$/.test(name)) name += ".md";
  const parts = from.split("/").slice(0, -1);
  if (!name.startsWith("/")) {
    for (const part of name.split("/")) {
      if (part === "..") parts.pop();
      else if (part && part !== ".") parts.push(part);
    }
    const relative = parts.join("/");
    if (paths.includes(relative)) return relative;
  }
  name = name.replace(/^\//, "");
  if (paths.includes(name)) return name;
  const matches = paths.filter((p) => p.split("/").at(-1) === name);
  if (matches.length === 1) return matches[0];
}

/** Only document-level headings delimit sections. Keep code and quoted headings in their body. */
export function markdownHeadings(source: string) {
  return parser
    .parse(source)
    .children.flatMap((node) =>
      node.type === "heading"
        ? [
            {
              title: toString(node),
              level: node.depth,
              start: node.position!.start.offset!,
              end: node.position!.end.offset!,
            },
          ]
        : [],
    );
}

export function headingText(value: string) {
  return value
    .replace(/[\r\n]+/g, " ")
    .replace(/([\\`*_{}\[\]<>#!~|&])/g, "\\$1");
}
