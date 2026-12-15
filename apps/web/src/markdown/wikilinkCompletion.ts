import {
  insertCompletionText,
  pickedCompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
  type CompletionSource,
} from "@codemirror/autocomplete";
import { syntaxTree } from "@codemirror/language";
import type { EditorState } from "@codemirror/state";
import type { SyntaxNode } from "@lezer/common";
import { isFolder } from "../entryPaths";

export type WikiLinkContext = {
  from: number;
  query: string;
};

const codeNodes = new Set(["CodeBlock", "FencedCode", "InlineCode"]);
const unfinishedWikiLink = /(?<!\\)\[\[([^\[\]\n|]*)$/u;

export function wikiLinkContext(
  source: string,
  position = source.length,
): WikiLinkContext | undefined {
  const end = Math.max(0, Math.min(position, source.length));
  const lineStart = source.lastIndexOf("\n", end - 1) + 1;
  const line = source.slice(lineStart, end);
  const match = unfinishedWikiLink.exec(line);
  if (!match) return;
  return {
    from: lineStart + match.index + 2,
    query: match[1],
  };
}

export function slashWikiLinkContext(
  source: string,
  position = source.length,
): WikiLinkContext | undefined {
  const end = Math.max(0, Math.min(position, source.length));
  const text = source.slice(0, end);
  if (!text.startsWith("/") || text.includes("\n")) return;
  return {
    from: 0,
    query: text.slice(1),
  };
}

export function wikiLinkText(path: string) {
  return `[[${path}]]`;
}

function fileName(path: string) {
  return path.slice(path.lastIndexOf("/") + 1);
}

function matchScore(path: string, query: string) {
  if (!query) return 0;
  const name = fileName(path).toLocaleLowerCase();
  const full = path.toLocaleLowerCase();
  if (name === query) return 0;
  if (name.startsWith(query)) return 1;
  if (full.startsWith(query)) return 2;
  if (name.includes(query)) return 3;
  return 4;
}

export function wikiLinkCandidates(paths: readonly string[], query: string) {
  const normalized = query.trim().toLocaleLowerCase();
  return [...new Set(paths)]
    .filter((path) => !isFolder(path) && !/[\[\]|\r\n]/.test(path))
    .filter((path) => {
      if (!normalized) return true;
      const full = path.toLocaleLowerCase();
      return (
        full.includes(normalized) ||
        fileName(path).toLocaleLowerCase().includes(normalized)
      );
    })
    .sort(
      (a, b) =>
        matchScore(a, normalized) - matchScore(b, normalized) ||
        a.localeCompare(b),
    );
}

export function unclosedBacktick(line: string) {
  let delimiter = 0;
  for (let i = 0; i < line.length;) {
    if (line[i] === "\\") {
      i += 2;
      continue;
    }
    if (line[i] !== "`") {
      i++;
      continue;
    }
    let end = i + 1;
    while (end < line.length && line[end] === "`") end++;
    const length = end - i;
    if (!delimiter) delimiter = length;
    else if (delimiter === length) delimiter = 0;
    i = end;
  }
  return delimiter > 0;
}

function inCode(state: EditorState, position: number) {
  let node: SyntaxNode | null = syntaxTree(state).resolveInner(position, -1);
  while (node) {
    if (codeNodes.has(node.name)) return true;
    node = node.parent;
  }
  const line = state.doc.lineAt(position);
  return unclosedBacktick(state.sliceDoc(line.from, position));
}

function option(path: string): Completion {
  const name = fileName(path);
  const folder = path.slice(0, Math.max(0, path.length - name.length - 1));
  return {
    label: path,
    displayLabel: name,
    detail: folder || "笔记库根目录",
    type: "text",
    apply(view, completion, from, to) {
      const closeTo = view.state.sliceDoc(to, to + 2) === "]]" ? to + 2 : to;
      view.dispatch({
        ...insertCompletionText(view.state, completion.label + "]]", from, closeTo),
        annotations: pickedCompletion.of(completion),
      });
    },
  };
}

export function wikiLinkCompletion(
  paths: () => readonly string[],
): CompletionSource {
  return function complete(context: CompletionContext): CompletionResult | null {
    const line = context.state.doc.lineAt(context.pos);
    const match = wikiLinkContext(line.text, context.pos - line.from);
    if (!match || inCode(context.state, context.pos)) return null;
    const options = wikiLinkCandidates(paths(), match.query).map(option);
    if (!options.length) return null;
    return {
      from: line.from + match.from,
      to: context.pos,
      options,
      filter: false,
      update: (_previous, _from, _to, next) => complete(next),
    };
  };
}
