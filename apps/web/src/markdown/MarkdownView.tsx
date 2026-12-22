import {
  createContext,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import { highlightTree } from "@lezer/highlight";
import { fenceLanguage, codeTokens } from "./codeHighlight";
import Markdown, { type Components } from "react-markdown";
import type { Root } from "hast";
import { visit } from "unist-util-visit";
import katex from "rehype-katex";
import "katex/dist/katex.min.css";
import { boardStrokes, Whiteboard } from "./Whiteboard";
import { extensions, noteSyntax, tagSyntax } from "./document";
import { MermaidDiagram } from "./MermaidDiagram";

export function TagLink({ name, open }: { name: string; open: (tag: string) => void }) {
  return <button type="button" className="note-inline-tag" onClick={event => {
    if (event.detail && !window.getSelection()?.isCollapsed) return;
    open(name);
  }}><span className="note-tag-prefix">#</span>{name}</button>;
}

export type MarkdownIO = {
  tag?: (tag: string) => void;
  image?: (src: string, alt: string) => ReactNode;
  link?: (href: string, label: string) => boolean;
};
const RenderContext = createContext<{
  io: MarkdownIO;
  toggle?: (pos: number) => void;
}>({ io: {} });
export function Code({ className, children }: { className?: string; children?: ReactNode }) {
  const language = className?.match(/(?:^|\s)language-([^\s]+)/)?.[1];
  const diagram = language?.toLowerCase() === "mermaid";
  const content = useMemo(() => {
    const parser = !diagram && language && fenceLanguage(language)?.parser;
    if (!parser || typeof children !== "string" || children.length > 100_000) return children;
    const parts: ReactNode[] = [];
    let cursor = 0;
    highlightTree(parser.parse(children), codeTokens, (from, to, style) => {
      if (from > cursor) parts.push(children.slice(cursor, from));
      parts.push(<span key={from} className={style}>{children.slice(from, to)}</span>);
      cursor = to;
    });
    parts.push(children.slice(cursor));
    return parts;
  }, [diagram, language, children]);
  if (diagram) return <MermaidDiagram source={String(children).trimEnd()} />;
  return <code className={className} data-language={language}>{content}</code>;
}
const components: Components = {
  pre: ({ node, ...props }) => (
    <pre {...props} className="markdown-code-block" />
  ),
  img: function Image({ src, alt }) {
    const { io } = useContext(RenderContext);
    if (typeof src !== "string") return null;
    return io.image ? io.image(src, alt || "") : <img src={src} alt={alt} />;
  },
  a: function Link({ href, children }) {
    const { io } = useContext(RenderContext);
    if (io.tag && href?.startsWith("#wenote-tag=") && typeof children === "string" && children.startsWith("#"))
      return <TagLink open={io.tag} name={children.slice(1)} />;
    return (
      <a
        href={href}
        target={href?.startsWith("#") ? undefined : "_blank"}
        rel="noreferrer"
        onClick={(e) => {
          if (href && io.link?.(href, e.currentTarget.textContent || ""))
            e.preventDefault();
        }}
      >
        {children}
      </a>
    );
  },
  code: Code,
  li: function Item({ node, children, ...props }) {
    const { toggle } = useContext(RenderContext);
    return (
      <li
        {...props}
        onClick={(e) => {
          if (toggle && (e.target as Element).matches("input[type=checkbox]")) {
            e.stopPropagation();
            toggle(node?.position?.start.offset ?? 0);
          }
        }}
      >
        {children}
      </li>
    );
  },
  input: function Task({ checked }) {
    const { toggle } = useContext(RenderContext);
    return (
      <input
        type="checkbox"
        checked={checked}
        readOnly
        disabled={!toggle}
        aria-label="任务完成"
      />
    );
  },
};
const inlineComponents: Components = {
  ...components,
  p: ({ children }) => <>{children}</>,
};

export function MarkdownView({
  text,
  io,
  toggle,
  preview,
}: {
  text: string;
  io: MarkdownIO;
  toggle?: (pos: number) => void;
  preview?: "block" | "inline";
}) {
  const body = useMemo(
    () => (
      <Markdown
        remarkPlugins={[...extensions, ...(io.tag ? [() => tagSyntax(text)] : []), noteSyntax]}
        rehypePlugins={[
          [katex, { trust: false }],
          () => (tree: Root) => {
            for (const n of tree.children) {
              if (n.type === "element" && n.position) {
                n.properties["data-block-start"] = n.position.start.offset;
              }
            }
            // A click in a rendered table cell should put the caret on that character.
            if (preview)
              visit(tree, "text", (n, i, parent) => {
                if (
                  i === undefined ||
                  parent?.type !== "element" ||
                  parent.tagName === "code" ||
                  !n.position
                )
                  return;
                const start = n.position.start.offset!,
                  end = n.position.end.offset!;
                if (text.slice(start, end) !== n.value) return;
                parent.children[i] = {
                  type: "element",
                  tagName: "span",
                  properties: { "data-text-start": start },
                  children: [n],
                };
                return i + 1;
              });
          },
        ]}
        components={preview === "inline" ? inlineComponents : components}
      >
        {text}
      </Markdown>
    ),
    [text, preview, !!io.tag],
  );
  const strokes = boardStrokes(text);
  if (strokes) return <Whiteboard strokes={strokes} />;
  const Tag = preview === "inline" ? "span" : "div";
  return (
    <RenderContext.Provider value={{ io, toggle }}>
      <Tag className="reading">{body}</Tag>
    </RenderContext.Provider>
  );
}
