import { visit } from "unist-util-visit";
import { closeHistory } from "@milkdown/kit/prose/history";
import { sourceFindExtension } from "../find/sourceFind";
import { richFindPlugin, richSurface } from "../find/richFind";
import { FindBinding, useFindMessage } from "../find/binding";
import { useContext, useEffect, useRef, useState, type RefObject } from "react";
import { WikiLinkMenu, type WikiMenu } from "./WikiLinkMenu";
import { Crepe } from "@milkdown/crepe";
import { codeBlockConfig } from "@milkdown/kit/component/code-block";
import { CrepeMermaidPreviews, withMermaid } from "./CrepeMermaid";
import { editorViewCtx, editorViewOptionsCtx, parserCtx, remarkStringifyOptionsCtx, serializerCtx } from "@milkdown/kit/core";
import { richAction } from "./richToolbar";
import { syntaxHighlighting } from "@codemirror/language";
import { codeTokens } from "./codeHighlight";
import type { MarkId } from "./toolbar";
import { Plugin, type SelectionBookmark } from "@milkdown/kit/prose/state";
import { Slice, type Node as PMNode } from "@milkdown/kit/prose/model";
import type { EditorView } from "@milkdown/kit/prose/view";
import { splitListItem } from "@milkdown/kit/prose/schema-list";
import { $prose } from "@milkdown/kit/utils";
import "@milkdown/crepe/theme/common/style.css";
import "@milkdown/crepe/theme/frame.css";
import "./crepe.css";
import { crepeTags, paintCrepeTags } from "./crepeTags";
import { crepeWikiLinks, cursorInWikiLink } from "./crepeWikiLinks";
import type { MarkdownIO } from "./MarkdownView";
import { parseMarkdown } from "./document";
import { bodyTags } from "../tags";
import { patchBlocks, type RichWriting, type Span } from "./crepeSource";
import {
  slashWikiLinkContext,
  wikiLinkCandidates,
  wikiLinkContext,
} from "./wikilinkCompletion";

type Props = {
  focusFrom: RefObject<Element | null>;
  text: string;
  edit: (value: string) => void;
  openSplit: () => void;
  writing?: RefObject<RichWriting | null>;
  upload?: (file: File) => Promise<string>;
  imageURL?: (url: string) => Promise<string>;
  wikiLinks?: readonly string[];
  openLink?: MarkdownIO["link"];
};

type CrepeWikiMenu = WikiMenu & { query: string; from: number; to: number };

function sameWikiLinkMenu(a: CrepeWikiMenu | null, b: CrepeWikiMenu | null) {
  if (!a || !b) return a === b;
  return (
    a.query === b.query &&
    a.from === b.from &&
    a.to === b.to &&
    a.selected === b.selected &&
    a.left === b.left &&
    a.top === b.top &&
    a.bottom === b.bottom &&
    a.candidates.length === b.candidates.length &&
    a.candidates.every((path, index) => path === b.candidates[index])
  );
}

function wikiLinkMenu(view: EditorView, paths: readonly string[]) {
  const { selection } = view.state;
  if (!selection.empty) return null;
  const { $from } = selection;
  if (
    !$from.parent.isTextblock ||
    $from.parent.type.name === "code_block" ||
    (view.state.storedMarks ?? $from.marks()).some(mark => mark.type.spec.code)
  )
    return null;
  const context = wikiLinkContext($from.parent.textContent, $from.parentOffset);
  if (!context || cursorInWikiLink(view.state)) return null;
  const candidates = wikiLinkCandidates(paths, context.query);
  if (!candidates.length) return null;
  const coords = view.coordsAtPos(selection.from);
  return {
    candidates,
    query: context.query,
    from: $from.start() + context.from,
    to: selection.from,
    selected: 0,
    left: coords.left,
    top: coords.top,
    bottom: coords.bottom,
  } satisfies CrepeWikiMenu;
}

const wikiLinkMenuIcon = `
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
    <path d="M9.2 14.8 7.8 16.2a3 3 0 0 1-4.2-4.2l3-3a3 3 0 0 1 4.2 0" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8"/>
    <path d="m14.8 9.2 1.4-1.4a3 3 0 0 1 4.2 4.2l-3 3a3 3 0 0 1-4.2 0" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8"/>
    <path d="m8.5 15.5 7-7" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8"/>
  </svg>`;

const unsupported = "这篇笔记含有需要保留原文的语法，请在分屏编辑的源码栏修改。";
function insertWikiLinkFromSlash(
  view: EditorView,
  paths: readonly string[],
) {
  const { selection } = view.state;
  if (!selection.empty) return false;
  const { $from } = selection;
  if (
    !$from.parent.isTextblock ||
    $from.parent.type.name === "code_block" ||
    (view.state.storedMarks ?? $from.marks()).some(mark => mark.type.spec.code)
  )
    return false;
  const context = slashWikiLinkContext(
    $from.parent.textContent,
    $from.parentOffset,
  );
  if (!context || !wikiLinkCandidates(paths, context.query).length)
    return false;
  view.dispatch(
    view.state.tr.insertText(
      `[[${context.query}`,
      $from.start() + context.from,
      selection.from,
    ),
  );
  view.focus();
  return true;
}

// Crepe adds a writable empty paragraph after a terminal list, quote or table.
// It acquires a Markdown source range when the user starts typing into it.
function markdownBlocks(doc: PMNode) {
  const nodes = doc.content.content;
  const last = nodes.at(-1);
  const previous = nodes.at(-2);
  if (
    previous &&
    previous.type.name !== "heading" &&
    previous.type.name !== "paragraph" &&
    last?.type.name === "paragraph" &&
    last.content.size === 0
  ) {
    return nodes.slice(0, -1);
  }
  return nodes;
}

export default function CrepeEditor(props: Props) {
  const find = useContext(FindBinding);
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const emitted = useRef(props.text);
  const [initial, reset] = useState(props.text);
  const [message, report] = useState("");
  const [wikiMenu, setWikiMenu] = useState<CrepeWikiMenu | null>(null);
  const wikiMenuRef = useRef<CrepeWikiMenu | null>(null);
  const wikiView = useRef<EditorView | null>(null);
  const wikiDismissed = useRef<{
    from: number;
    to: number;
    query: string;
  } | null>(null);
  const chooseWikiLink = (path: string) => {
    const view = wikiView.current;
    const menu = wikiMenuRef.current;
    if (!view || !menu) return false;
    view.dispatch(view.state.tr.insertText(`${path}]]`, menu.from, menu.to));
    view.focus();
    wikiDismissed.current = null;
    wikiMenuRef.current = null;
    setWikiMenu(null);
    return true;
  };
  useFindMessage(message === unsupported || (message && host.current?.firstElementChild?.hasAttribute("hidden")) ? "正文不可用" : undefined);
  useEffect(() => {
    if (emitted.current !== props.text) {
      emitted.current = props.text;
      reset(props.text);
    }
  }, [props.text]);
  useEffect(() => {
    wikiMenuRef.current = null;
    setWikiMenu(null);
    const mount = document.createElement("div");
    host.current!.replaceChildren(mount);
    let active = true;
    report("");
    const tree = parseMarkdown(initial);
    const hasHeader = tree.children[0]?.type === "yaml";
    const blocks = hasHeader ? tree.children.slice(1) : tree.children;
    if (
      (hasHeader && !blocks.length) ||
      blocks.some((n) =>
        ["yaml", "definition", "html", "footnoteDefinition"].includes(n.type),
      )
    ) {
      report(unsupported);
      return;
    }
    let source = initial;
    let ranges: Span[] = blocks.map((n) => [
      n.position!.start.offset!,
      n.position!.end.offset!,
    ]);
    if (!ranges.length) ranges = [[source.length, source.length]];
    const protectedBlocks = new WeakSet<PMNode>();
    const originals = new WeakMap<PMNode, string>();
    const bookmarks = new Set<{ position: SelectionBookmark }>();
    const imageURLs = new Set<string>();
    let detachFind: (() => void) | undefined;
    let initialized = false;
    let originalDoc: PMNode;
    const initialRanges = ranges;
    const updateWikiMenu = (view: EditorView) => {
      if (!active) return;
      const next = wikiLinkMenu(view, latest.current.wikiLinks ?? []);
      if (next) {
        const dismissed = wikiDismissed.current;
        if (
          dismissed &&
          dismissed.from === next.from &&
          dismissed.to === next.to &&
          dismissed.query === next.query
        ) {
          if (wikiMenuRef.current) {
            wikiMenuRef.current = null;
            setWikiMenu(null);
          }
          return;
        }
        wikiDismissed.current = null;
        const previous = wikiMenuRef.current;
        if (previous?.from === next.from && previous.query === next.query) {
          next.selected = Math.max(0, next.candidates.indexOf(previous.candidates[previous.selected]));
        }
      }
      if (sameWikiLinkMenu(wikiMenuRef.current, next)) return;
      wikiMenuRef.current = next;
      setWikiMenu(next);
    };
    const moveWikiSelection = (offset: number) => {
      const menu = wikiMenuRef.current;
      if (!menu) return false;
      const selected = (menu.selected + offset + menu.candidates.length) % menu.candidates.length;
      const next = { ...menu, selected };
      wikiMenuRef.current = next;
      setWikiMenu(next);
      return true;
    };
    const handleWikiKeyDown = (event: KeyboardEvent) => {
      const menu = wikiMenuRef.current;
      if (!menu || event.isComposing) return false;
      if (event.key === "ArrowDown") {
        event.preventDefault();
        moveWikiSelection(1);
        return true;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        moveWikiSelection(-1);
        return true;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        return chooseWikiLink(menu.candidates[menu.selected]);
      }
      if (event.key === "Escape") {
        event.preventDefault();
        wikiDismissed.current = {
          from: menu.from,
          to: menu.to,
          query: menu.query,
        };
        wikiMenuRef.current = null;
        setWikiMenu(null);
        return true;
      }
      return false;
    };
    const captureWikiKeyDown = (event: KeyboardEvent) => {
      if (!handleWikiKeyDown(event)) return;
      event.stopImmediatePropagation();
    };
    window.addEventListener("keydown", captureWikiKeyDown, true);
    // Keep a literal escape visible to the editor. Otherwise parsing drops
    // it and the next edit anywhere in the same paragraph creates a tag.
    const bodyStart = hasHeader ? ranges[0][0] : 0;
    const escapes = new Map<number, string>();
    const bom = Number(initial.startsWith("\ufeff"));
    if (initial.includes("\\#")) visit(tree, "text", node => {
      const start = node.position!.start.offset! + bom;
      const raw = initial.slice(start, node.position!.end.offset! + bom);
      for (const match of raw.matchAll(/(?<!\\)\\#(?=[\p{L}\p{N}_])/gu))
        escapes.set(start + match.index, "\\\\");
    });
    // A tag such as #_one_ must stay literal when Crepe parses emphasis.
    if (initial.includes("#_")) for (const { start, name } of bodyTags(initial, tree)) {
      if (!name.startsWith("_")) continue;
      for (const match of name.matchAll(/_/g)) escapes.set(start + 1 + match.index, "\\");
    }
    let input = "", cursor = bodyStart;
    for (const [at, extra] of [...escapes].sort(([a], [b]) => a - b)) {
      if (at < cursor) continue;
      input += initial.slice(cursor, at) + extra;
      cursor = at;
    }
    const editor = new Crepe({
      root: mount,
      defaultValue: input + initial.slice(cursor),
      featureConfigs: {
        [Crepe.Feature.CodeMirror]: {
          theme: [],
          extensions: [syntaxHighlighting(codeTokens), ...(find ? [sourceFindExtension] : [])],
          previewLabel: "预览",
          previewToggleText: (previewOnly) => previewOnly ? "编辑源码" : "隐藏源码",
        },
        [Crepe.Feature.BlockEdit]: {
          blockHandle: { getOffset: () => 4 },
          buildMenu(builder) {
            builder.addGroup("wenote", "WeNote").addItem("wiki-link", {
              label: "笔记链接",
              icon: wikiLinkMenuIcon,
              onRun(ctx) {
                insertWikiLinkFromSlash(
                  ctx.get(editorViewCtx),
                  latest.current.wikiLinks ?? [],
                );
              },
            });
          },
        },
        [Crepe.Feature.ImageBlock]: {
          onUpload: (file) => {
            if (!latest.current.upload) throw Error("当前无法上传图片");
            return latest.current.upload(file);
          },
          async proxyDomURL(url) {
            const result = (await latest.current.imageURL?.(url)) ?? url;
            if (result.startsWith("blob:")) {
              if (active) imageURLs.add(result);
              else URL.revokeObjectURL(result);
            }
            return result;
          },
        },
      },
    });
    editor.editor.config((ctx) => {
      ctx.update(codeBlockConfig.key, withMermaid);
      ctx.update(editorViewOptionsCtx, options => ({
        ...options,
        handleKeyDown(view, event) {
          if (options.handleKeyDown?.call(this, view, event)) return true;
          if (event.key !== "Enter" || event.isComposing || view.composing ||
              event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return false;
          const { $from } = view.state.selection;
          const item = $from.node(-1);
          if (!item || item.type.name !== "list_item" || item.attrs.checked !== true || !$from.parent.content.size)
            return false;
          // Enter creates a new task. Keep the completed state on the original item.
          return splitListItem(item.type, { ...item.attrs, checked: false })(view.state, view.dispatch);
        },
      }));
      ctx.update(remarkStringifyOptionsCtx, options => {
        const text = options.handlers?.text;
        if (!text) return options;
        return { ...options, handlers: { ...options.handlers,
          text(node, parent, state, info) {
            const markdown = text(node, parent, state, info)
              // The Markdown serializer escapes a leading hash even when
              // followed by a name, where it cannot start an ATX heading.
              .replace(/(?<!\\)(\\{0,2})#((?:\\?_|[\p{L}\p{M}\p{N}/-])+)/gu,
                (_, escape: string, name: string) => (escape.length === 2 ? "\\#" : "#") + name.replaceAll("\\_", "_"));
            if (parent?.type === "link" || !node.value.includes("[[")) return markdown;
            // Crepe escapes opening brackets in ordinary text. Keep complete wiki links indexable.
            return markdown.replace(/(?<!\\)\\\[\\\[(?=[^\[\]\n]+\]\])/g, "[[");
          },
        } };
      });
    });
    editor.editor.use($prose(() => crepeWikiLinks((href, label) => latest.current.openLink?.(href, label))));
    editor.editor.use($prose(() => crepeTags));
    if (find) editor.editor.use($prose(() => richFindPlugin));
    editor.editor.use(
      $prose(
        () =>
          new Plugin({
            props: {
              handleKeyDown(view, event) {
                return handleWikiKeyDown(event);
              },
            },
            view(view) {
              wikiView.current = view;
              updateWikiMenu(view);
              return {
                update: updateWikiMenu,
                destroy() {
                  if (wikiView.current === view) wikiView.current = null;
                },
              };
            },
          }),
      ),
    );
    editor.editor.use(
      $prose(
        (ctx) =>
          new Plugin({
            filterTransaction(tr, state) {
              // Table clicks schedule a selection for the next frame. Typing may
              // already have changed the document that selection belongs to.
              if (tr.selectionSet && !tr.docChanged && !tr.before.eq(state.doc)) return false;
              if (!active || !initialized || !tr.docChanged) return true;
              const retained = new Set(tr.doc.content.content);
              if (
                tr.before.content.content.some(
                  (n) => protectedBlocks.has(n) && !retained.has(n),
                )
              ) {
                report("此段包含笔记专用语法，请在分屏编辑的源码栏修改此段。");
                return false;
              }
              for (const pending of bookmarks)
                pending.position = pending.position.map(tr.mapping);
              return true;
            },
            view: () => ({
              update(view, prev) {
                if (!active || !initialized || prev.doc.eq(view.state.doc))
                  return;
                find?.changed();
                if (view.state.doc.eq(originalDoc)) {
                  ranges = initialRanges;
                  source = emitted.current = initial;
                  latest.current.edit(initial);
                  return;
                }
                const before = markdownBlocks(prev.doc),
                  after = markdownBlocks(view.state.doc);
                let first = 0,
                  oldEnd = before.length,
                  newEnd = after.length;
                while (
                  first < oldEnd &&
                  first < newEnd &&
                  before[first] === after[first]
                )
                  first++;
                if (first === oldEnd && first === newEnd) return;
                while (
                  oldEnd > first &&
                  newEnd > first &&
                  before[oldEnd - 1] === after[newEnd - 1]
                ) {
                  oldEnd--;
                  newEnd--;
                }
                const changed = after
                  .slice(first, newEnd)
                  .map(
                    (n) =>
                      originals.get(n) ??
                      ctx
                        .get(
                          serializerCtx,
                        )(view.state.schema.topNodeType.create(null, n))
                        .replace(/\n$/, ""),
                  );
                const insert = first === oldEnd;
                const prefix = insert && first === before.length ? "\n\n" : "";
                const suffix = insert && first < before.length ? "\n\n" : "";
                let offset =
                  (ranges[first]?.[0] ?? ranges.at(-1)![1]) + prefix.length;
                const updated: Span[] = changed.map((raw) => {
                  const start = offset;
                  offset += raw.length + 2;
                  return [start, start + raw.length];
                });
                const next = patchBlocks(
                  source,
                  ranges,
                  first,
                  oldEnd,
                  prefix + changed.join("\n\n") + suffix,
                );
                const delta = next.length - source.length;
                ranges = [
                  ...ranges.slice(0, first),
                  ...updated,
                  ...ranges
                    .slice(oldEnd)
                    .map(([a, b]): Span => [a + delta, b + delta]),
                ];
                source = next;
                emitted.current = next;
                latest.current.edit(next);
              },
            }),
          }),
      ),
    );
    const ready = editor
      .create()
      .then(() => {
        if (!active) return;
        editor.editor.action((ctx) => {
          const view = ctx.get(editorViewCtx);
          originalDoc = view.state.doc;
          const nodes = markdownBlocks(originalDoc);
          if (ranges.length !== nodes.length)
            throw Error(unsupported);
          nodes.forEach((n, i) => {
            const raw = initial.slice(...ranges[i]);
            originals.set(n, raw);
            // Mermaid labels can contain literal markup such as <br/>.
            if (n.type.name === "code_block" && n.attrs.language.toLowerCase() === "mermaid") return;
            const complexWikiBlock = raw.includes("[[") && !n.isTextblock;
            if (complexWikiBlock || /\\\[\\?\[|^>\s*\[!|<\/?[a-z][^>]*>/im.test(raw))
              protectedBlocks.add(n);
          });
          initialized = true;
          detachFind = find?.attach(richSurface(view));
          // A mode switch may finish loading after the user has focused another control.
          const focusFrom = latest.current.focusFrom;
          if (focusFrom.current && document.activeElement === focusFrom.current) view.focus();
          focusFrom.current = null;
          if (props.writing)
            props.writing.current = {
              focusedView: () => view.root.activeElement === view.dom ? view : undefined,
              async compositionEnd() {
                if (view.composing)
                  await new Promise<void>((resolve) => {
                    view.dom.addEventListener(
                      "compositionend",
                      () => setTimeout(resolve, 0),
                      { once: true },
                    );
                    (view.dom as HTMLElement).blur();
                  });
              },
              insertion() {
                const bookmark = {
                  position: view.state.selection.getBookmark(),
                };
                bookmarks.add(bookmark);
                return Object.assign((markdown: string) => {
                  if (!active || !bookmarks.delete(bookmark)) return false;
                  const doc = ctx.get(parserCtx)(markdown);
                  // Crepe represents block image alt text as a numeric width. Keep the
                  // uploaded Markdown for untouched blocks so exports retain the filename.
                  const blocks = parseMarkdown(markdown).children;
                  if (blocks.length === doc.childCount) {
                    doc.forEach((node, _offset, index) => {
                      const span = blocks[index].position;
                      if (node.type.name === "image-block" && span)
                        originals.set(node, markdown.slice(span.start.offset, span.end.offset));
                    });
                  }
                  const selection = bookmark.position.resolve(view.state.doc);
                  const tr = view.state.tr
                    .setSelection(selection)
                    .replaceSelection(Slice.maxOpen(doc.content));
                  view.dispatch(tr);
                  return true;
                }, { cancel: () => { bookmarks.delete(bookmark); } });
              },
              paintTags: ranges => paintCrepeTags(view, ranges),
              replaceTag(length, value) {
                const { head } = view.state.selection;
                view.dispatch(closeHistory(view.state.tr).insertText(value, head - length, head).scrollIntoView());
                view.dispatch(closeHistory(view.state.tr));
              },
              run: (command, options) => richAction(ctx, command, options),
              selectionText: () => view.state.doc.textBetween(view.state.selection.from, view.state.selection.to, " "),
              focus: () => view.focus(),
              marks() {
                const { from, to, $from, empty } = view.state.selection;
                const names: Record<MarkId, string> = { bold: "strong", italic: "emphasis", strike: "strike_through", "inline-code": "inlineCode" };
                return (Object.keys(names) as MarkId[]).filter(id => {
                  const mark = view.state.schema.marks[names[id]];
                  return mark && (empty ? mark.isInSet(view.state.storedMarks ?? $from.marks()) : view.state.doc.rangeHasMark(from, to, mark));
                });
              },
            };
        });
      })
      .catch((e) => {
        if (active) {
          mount.hidden = true;
          report(String(e));
        }
      });
    return () => {
      detachFind?.();
      active = false;
      window.removeEventListener("keydown", captureWikiKeyDown, true);
      if (wikiView.current) wikiView.current = null;
      wikiMenuRef.current = null;
      wikiDismissed.current = null;
      if (props.writing) props.writing.current = null;
      bookmarks.clear();
      for (const url of imageURLs) URL.revokeObjectURL(url);
      void ready.then(() => editor.destroy());
    };
  }, [initial, props.writing]);
  return (
    <section aria-label="可视化编辑器">
      {message && (
        <p role="status">
          {message} <button onClick={props.openSplit}>打开分屏编辑</button>
        </p>
      )}
      <div ref={host} />
      <CrepeMermaidPreviews editor={host} />
      {wikiMenu && <WikiLinkMenu wikiMenu={wikiMenu} chooseWikiLink={chooseWikiLink} />}
    </section>
  );
}
