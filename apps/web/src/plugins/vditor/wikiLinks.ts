import { wikiLinksIn } from "../../markdown/document";

export const wikiExcluded = [
  "code", "pre:not(.vditor-reset)", "a", ".wenote-wiki", ".vditor-ir__marker", ".vditor-ir__preview",
  '[data-type="a"]', '[data-type="link-ref"]', '[data-type="link-ref-defs-block"]', '[data-type="img"]',
].join(",");

// Vditor inserts <wbr> at the caret or selection endpoints during editing.
// Match across those breaks and put them back at the same source offsets.
function decorate(node: Text) {
  let text = node.data, after = node.nextSibling;
  const breaks: number[] = [];
  while (after?.nodeName === "WBR" && after.nextSibling?.nodeType === Node.TEXT_NODE) {
    breaks.push(text.length);
    text += after.nextSibling.nodeValue;
    after = after.nextSibling.nextSibling;
  }
  const parts = document.createDocumentFragment();
  let offset = 0;
  function append(parent: HTMLElement | DocumentFragment, to: number) {
    // A caret just after ]] belongs outside the link.
    while (breaks[0] < to || (parent === parts && breaks[0] === to)) {
      const pos = breaks.shift()!;
      parent.append(text.slice(offset, pos), document.createElement("wbr"));
      offset = pos;
    }
    parent.append(text.slice(offset, to));
    offset = to;
  }
  // Lute reads span text verbatim. Keep the original [[target|label]] and
  // let Vditor reveal its markers when the caret enters the link.
  for (const { from, to, target, label, href } of wikiLinksIn(text)) {
    append(parts, from);
    const wrapper = document.createElement("span");
    wrapper.className = "vditor-ir__node wenote-wiki";
    if (breaks.length && breaks[0] < to) wrapper.classList.add("vditor-ir__node--expand");
    const start = document.createElement("span");
    const end = document.createElement("span");
    start.className = end.className = "vditor-ir__marker";
    const link = document.createElement("span");
    link.className = "vditor-ir__link";
    link.setAttribute("role", "link");
    link.tabIndex = 0;
    link.title = target;
    link.dataset.wikiHref = href;
    append(start, to - 2 - label.length);
    append(link, to - 2);
    append(end, to);
    wrapper.append(start, link, end);
    parts.append(wrapper);
  }
  if (!offset) return;
  append(parts, text.length);
  while (node.nextSibling !== after) node.nextSibling!.remove();
  node.replaceWith(parts);
}

export function renderWikiLinks(html: string) {
  if (!html.includes("[[") && !html.includes("[<wbr>[")) return html;
  const template = document.createElement("template");
  template.innerHTML = html;
  const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  for (let node; (node = walker.nextNode());) {
    if (node.nodeValue?.includes("[") && !node.parentElement?.closest(wikiExcluded)) nodes.push(node as Text);
  }
  for (const node of nodes) if (node.parentNode) decorate(node);
  return template.innerHTML;
}
