import { parse, type DefaultTreeAdapterTypes } from "parse5";

export type PagePayload = { body: string; contentType: string; truncated: boolean };
export type PageReader = (url: string, signal: AbortSignal, accept: string) => Promise<PagePayload>;

type Node = DefaultTreeAdapterTypes.Node;
const skip = new Set(["script", "style", "template", "noscript", "nav", "footer", "aside", "svg", "iframe"]);
const block = new Set(["article", "section", "div", "main", "header", "p", "pre", "li", "tr", "br", "h1", "h2", "h3", "h4", "h5", "h6"]);

function children(node: Node) {
  return "childNodes" in node ? node.childNodes : [];
}

function visible(node: Node) {
  return !("tagName" in node && (skip.has(node.tagName) || node.attrs.some(attr =>
    attr.name === "hidden" || (attr.name === "aria-hidden" && attr.value === "true"))));
}

function textOf(root: Node) {
  const pending: (Node | string)[] = [root];
  const parts: string[] = [];
  while (pending.length) {
    const item = pending.pop()!;
    if (typeof item === "string") { parts.push(item); continue; }
    if (!visible(item)) continue;
    if ("value" in item) { parts.push(item.value.replace(/\s+/g, " ")); continue; }
    if ("tagName" in item && block.has(item.tagName)) { parts.push("\n"); pending.push("\n"); }
    if ("tagName" in item && (item.tagName === "td" || item.tagName === "th")) parts.push(" ");
    const nodes = children(item);
    for (let i = nodes.length - 1; i >= 0; i--) pending.push(nodes[i]);
  }
  return parts.join("").replace(/ +/g, " ").replace(/ *\n[\s\n]*/g, "\n").trim();
}

function htmlText(html: string) {
  const document = parse(html);
  const pending: Node[] = [document];
  const article: Node[] = [];
  let body: Node = document, main: Node | undefined, title = "";
  while (pending.length) {
    const node = pending.pop()!;
    if (!visible(node)) continue;
    if ("tagName" in node) {
      if (node.tagName === "body") body = node;
      if (node.tagName === "title" && !title) title = textOf(node);
      if (node.tagName === "main" && !main) main = node;
      if (node.tagName === "article") article.push(node);
    }
    const nodes = children(node);
    for (let i = nodes.length - 1; i >= 0; i--) pending.push(nodes[i]);
  }
  return { title, text: textOf(main ?? (article.length === 1 ? article[0] : body)) };
}

export function pageText(page: PagePayload) {
  const [media] = page.contentType.toLowerCase().split(";");
  const html = ["text/html", "application/xhtml+xml"].includes(media.trim());
  if (!html && !/^(?:text\/(?:plain|markdown|x-markdown|csv|xml)|application\/(?:json|xml|[\w.+-]+\+(?:json|xml)))$/i.test(media.trim()))
    throw Error("网页返回的内容类型暂不支持");
  const bytes = Uint8Array.from(atob(page.body), c => c.charCodeAt(0));
  const meta = html ? new TextDecoder().decode(bytes.subarray(0, 1024)).match(/<meta\s+[^>]*?charset\s*=\s*["']?([\w.-]+)/i)?.[1] : undefined;
  const charset = page.contentType.match(/;\s*charset\s*=\s*["']?([\w.-]+)/i)?.[1] ?? meta;
  let decoder: TextDecoder;
  try { decoder = new TextDecoder(charset); } catch { decoder = new TextDecoder(); }
  const source = decoder.decode(bytes);
  const parsed = html ? htmlText(source) : { title: "", text: source.trim() };
  if (!parsed.text) throw Error("网页没有可读取的正文，可能需要登录或执行 JavaScript");
  return parsed;
}
