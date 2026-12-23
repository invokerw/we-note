import { createElement, Fragment, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "antd";
import Vditor from "vditor";
import { Formula } from "./Formula";
import { getColorScheme } from "../../appearance";
import { FindBinding } from "../../find/binding";
import { readSurface } from "../../find/dom";
import { parseMarkdown, tagHref, wikiLinksIn, type Branch } from "../../markdown/document";
import { bodyTags } from "../../tags";
import { Code, TagLink, type MarkdownIO } from "../../markdown/MarkdownView";
import { MermaidDiagram } from "../../markdown/MermaidDiagram";
import { loadLute } from "./lute";

const allowed = new Set("p div span h1 h2 h3 h4 h5 h6 em strong b i s del ins u sub sup mark kbd abbr small blockquote pre ul ol li table thead tbody tfoot tr th td details summary dl dt dd section".split(" "));
function safeURL(url: string | null) {
  if (!url) return;
  try {
    if (["http:", "https:", "mailto:"].includes(new URL(url, "https://wenote.invalid/").protocol)) return url;
  } catch { /* A malformed destination is plain text. */ }
}

type Props = {
  text: string;
  io: MarkdownIO;
  outline: Branch[];
  toggle?: (index: number, count: number) => void;
  onReady?: () => void;
};

// Parse into an inert template. Only create known elements and properties so
// links, attachments and diagrams go through WeNote before the browser sees them.
function renderPreview(fragment: DocumentFragment, { io, toggle, outline }: Props) {
  function link(href: string, label: ReactNode) {
    return <a href={href} rel="noreferrer" target={href.startsWith("#") ? undefined : "_blank"}
      onClick={event => {
        if (href.startsWith("#") && !href.startsWith("#wenote-link=")) {
          event.preventDefault();
          const elements = event.currentTarget.closest(".reading")?.querySelectorAll<HTMLElement>("[data-anchor]");
          const anchor = Array.from(elements ?? []).find(el => encodeURI("#" + el.dataset.anchor) === href || "#" + el.dataset.anchor === href);
          anchor?.scrollIntoView({ block: "center" });
        } else if (io.link?.(href, event.currentTarget.textContent ?? "")) event.preventDefault();
      }}>{label}</a>;
  }
  function wiki(text: string) {
    if (!text.includes("[[")) return text;
    const parts: ReactNode[] = [];
    let cursor = 0;
    for (const entry of wikiLinksIn(text)) {
      parts.push(text.slice(cursor, entry.from), <Fragment key={entry.from}>{link(entry.href, entry.label)}</Fragment>);
      cursor = entry.to;
    }
    return [...parts, text.slice(cursor)];
  }
  const offsets: number[] = [];
  function collect(items: Branch[]) {
    for (const item of items) { offsets.push(item.offset); collect(item.children); }
  }
  collect(outline);
  let heading = 0, task = 0;
  function children(node: Node, enableWiki = true): ReactNode {
    return Array.from(node.childNodes, (child, index) => <Fragment key={index}>{render(child, enableWiki)}</Fragment>);
  }
  function render(node: Node, enableWiki: boolean): ReactNode {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.nodeValue ?? "";
      return enableWiki ? wiki(text) : text;
    }
    // Template nodes belong to the template's separate, inert document.
    if (node.nodeType !== Node.ELEMENT_NODE) return null;
    const el = node as HTMLElement;
    const tag = el.localName;
    if (el.classList.contains("vditor-yml-front-matter")) return null;
    if (el.classList.contains("language-math")) return <Formula source={el.textContent ?? ""} block={tag === "div"} />;
    if (el.classList.contains("language-mermaid")) return <MermaidDiagram source={(el.textContent ?? "").trimEnd()} editing={!!toggle} />;
    if (tag === "code") return <Code className={el.className.match(/\blanguage-[\w+#.-]+/)?.[0]}>{el.textContent}</Code>;
    if (tag === "a") {
      const href = safeURL(el.getAttribute("href"));
      if (io.tag && href?.startsWith("#wenote-tag=") && el.textContent?.startsWith("#"))
        return <TagLink open={io.tag} name={el.textContent.slice(1)} />;
      return href ? link(href, children(el, false)) : children(el, false);
    }
    if (tag === "img") {
      const src = safeURL(el.getAttribute("src")), alt = el.getAttribute("alt") || "";
      if (!src) return alt;
      return io.image ? io.image(src, alt) : <img src={src} alt={alt} />;
    }
    if (tag === "input" && el.getAttribute("type") === "checkbox" && el.parentElement?.classList.contains("vditor-task")) {
      const index = task++;
      return <input type="checkbox" aria-label="任务完成" checked={el.hasAttribute("checked")} disabled={!toggle}
        onChange={() => toggle?.(index, task)} />;
    }
    if (tag === "br" || tag === "hr") return createElement(tag);
    if (!allowed.has(tag)) return null;
    const props: Record<string, unknown> = {};
    if (/^h[1-6]$/.test(tag)) props["data-block-start"] = offsets[heading++];
    if (el.id) props["data-anchor"] = el.id;
    if (tag === "pre") props.className = "markdown-code-block";
    if (tag === "ol" && el.hasAttribute("start")) props.start = Number(el.getAttribute("start"));
    if (tag === "td" || tag === "th") props.align = el.getAttribute("align");
    if (tag === "ul" && el.querySelector(":scope > .vditor-task")) props.className = "contains-task-list";
    if (el.classList.contains("vditor-task")) props.className = "task-list-item";
    return createElement(tag, props, children(el, enableWiki && tag !== "pre"));
  }
  return children(fragment);
}

export default function VditorPreview(props: Props) {
  const { text, toggle, onReady } = props;
  const root = useRef<HTMLDivElement>(null);
  const find = useContext(FindBinding);
  const [result, setResult] = useState<{ text: string; fragment: DocumentFragment }>();
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  const split = !!toggle;
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        await loadLute();
        if (!active) return;
        // Lute drops source positions. Mark only validated spans in its private
        // preview input, never in the editor or the saved Markdown.
        let input = "", start = 0;
        if (props.io.tag && text.includes("#")) {
          for (const range of bodyTags(text, parseMarkdown(text))) {
            input += text.slice(start, range.start) + "[#" + range.name.replaceAll("_", "\\_") + "](" + tagHref(range.name) + ")";
            start = range.end;
          }
        }
        const html = await Vditor.md2html(input + text.slice(start), {
          cdn: ".", mode: getColorScheme(), markdown: { sanitize: true, mark: true, inlineMath: true, imageCaption: false },
        });
        if (!active) return;
        const template = document.createElement("template");
        template.innerHTML = html;
        setResult({ text, fragment: template.content });
        setError(false);
      } catch { if (active) setError(true); }
    }, split ? 60 : 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [text, split, attempt]);
  useLayoutEffect(() => {
    if (!split && root.current && result) {
      onReady?.();
      return find?.attach(readSurface(root.current, root.current.parentElement!));
    }
  }, [find, split, result, onReady]);
  return <div className="reading vditor-reading" ref={root}>
    {error ? <p role="alert">Vditor 预览加载失败。<Button onClick={() => retry(n => n + 1)}>重新加载预览</Button></p>
      : result ? renderPreview(result.fragment, result.text === text ? props : { ...props, toggle: undefined })
      : <p role="status">正在载入预览…</p>}
  </div>;
}
