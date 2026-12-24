import type { Field, FindSurface, Paint } from "./matches";

export class DomField implements Field {
  readonly text: string;
  get heading() { return /^H[1-6]$/.test(this.parent.tagName); }
  private ends: number[] = [];
  constructor(
    readonly key: string,
    readonly parent: Element,
    readonly nodes: Text[],
  ) {
    let length = 0;
    this.text = nodes
      .map((node) => {
        length += node.length;
        this.ends.push(length);
        return node.data;
      })
      .join("");
  }
  private point(offset: number, end: boolean): [Text, number] {
    let lo = 0,
      hi = this.ends.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (end ? this.ends[mid] >= offset : this.ends[mid] > offset) hi = mid;
      else lo = mid + 1;
    }
    return [this.nodes[lo], offset - (this.ends[lo - 1] || 0)];
  }
  range(from: number, to: number) {
    const range = new Range();
    range.setStart(...this.point(from, false));
    range.setEnd(...this.point(to, true));
    return range;
  }
  // Read-only flowing text has monotonic line positions. Limit dense results
  // to visible lines, including in a single multi-megabyte text node.
  visible(top: number, bottom: number): [number, number] {
    const edge = (y: number) => {
      let lo = 0,
        hi = this.text.length;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (this.range(mid, mid + 1).getBoundingClientRect().bottom < y) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    };
    return [edge(top - 64), Math.min(this.text.length, edge(bottom + 64) + 1)];
  }
}

function readFields(root: HTMLElement, exclude?: string) {
  const ignored = "button,input,script,style,[hidden],[role=status],.katex-mathml" + (exclude ? `,${exclude}` : "");
  const fields = new Map<string, DomField>();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (node instanceof Element) {
        if (node.matches(ignored)) return NodeFilter.FILTER_REJECT;
        return node.tagName === "BR" ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  let parent: Element | null = null,
    nodes: Text[] = [];
  function flush() {
    if (parent && nodes.length) {
      const key = String(fields.size);
      fields.set(key, new DomField(key, parent, nodes));
    }
    nodes = [];
  }
  for (let node; (node = walker.nextNode());) {
    if (!(node instanceof Text)) {
      flush();
      continue;
    }
    const block =
      node.parentElement?.closest("p,h1,h2,h3,h4,h5,h6,li,td,th,pre,dt,dd,blockquote") || root;
    if (block !== parent) {
      flush();
      parent = block;
    }
    if (node.length && (block !== root || node.data.trim() || root.matches("pre"))) nodes.push(node);
  }
  flush();
  return fields;
}

export function revealRange(range: Range, scroller: HTMLElement) {
  const target = range.getBoundingClientRect(),
    box = scroller.getBoundingClientRect();
  if (target.top < box.top || target.bottom > box.bottom)
    scroller.scrollTop += target.top - box.top - (box.height - target.height) / 2;
  if (target.left < box.left || target.right > box.right)
    scroller.scrollLeft += target.left - box.left - (box.width - target.width) / 2;
}

type RangePaint = { range: Range; current: boolean };
// Drawing the fallback as click-through rectangles keeps React's text nodes,
// textarea undo, and Mind Elixir's editable labels intact on older WebViews.
export function domHighlights(clip: HTMLElement, fallbackClass = "") {
  let layer: HTMLElement | undefined,
    frame = 0,
    resize: ResizeObserver | undefined;
  let source: (() => Iterable<RangePaint>) | undefined;
  const native = typeof Highlight !== "undefined" && !!globalThis.CSS?.highlights;
  function draw() {
    frame = 0;
    if (!source || !layer) return;
    const box = clip.getBoundingClientRect();
    Object.assign(layer.style, {
      left: `${box.left}px`,
      top: `${box.top}px`,
      width: `${box.width}px`,
      height: `${box.height}px`,
    });
    const normal = native ? new Highlight() : null,
      active = native ? new Highlight() : null;
    const rectangles = document.createDocumentFragment();
    for (const { range, current } of source()) {
      normal?.add(range);
      if (current) active?.add(range);
      if (native && !current) continue;
      for (const rect of range.getClientRects()) {
        if (
          !rect.width ||
          rect.bottom < box.top ||
          rect.top > box.bottom ||
          rect.right < box.left ||
          rect.left > box.right
        )
          continue;
        const mark = document.createElement("i");
        if (current) mark.className = "current";
        Object.assign(mark.style, {
          left: `${rect.left - box.left}px`,
          top: `${rect.top - box.top}px`,
          width: `${rect.width}px`,
          height: `${rect.height}px`,
        });
        rectangles.append(mark);
      }
    }
    if (normal && active) {
      normal.priority = 2;
      active.priority = 3;
      CSS.highlights.set("note-find-all", normal);
      CSS.highlights.set("note-find-current", active);
    }
    layer.replaceChildren(rectangles);
  }
  function schedule() {
    if (source && !frame) frame = requestAnimationFrame(draw);
  }
  function clear() {
    if (!layer) return;
    window.removeEventListener("scroll", schedule, true);
    window.removeEventListener("resize", schedule);
    cancelAnimationFrame(frame);
    frame = 0;
    resize?.disconnect();
    source = undefined;
    layer.remove();
    layer = undefined;
    if (native) {
      CSS.highlights.delete("note-find-all");
      CSS.highlights.delete("note-find-current");
    }
  }
  return {
    clear,
    schedule,
    paint(ranges: () => Iterable<RangePaint>) {
      if (!layer) {
        layer = document.createElement("div");
        layer.className = "note-find-rects" + (native ? " native" : " " + fallbackClass);
        layer.setAttribute("aria-hidden", "true");
        document.body.appendChild(layer);
        window.addEventListener("scroll", schedule, true);
        window.addEventListener("resize", schedule);
        resize = new ResizeObserver(schedule);
        resize.observe(clip);
      }
      source = ranges;
      cancelAnimationFrame(frame);
      draw();
      return layer;
    },
  };
}

export function readSurface(root: HTMLElement, scroller: HTMLElement, exclude?: string): FindSurface {
  let fields = new Map<string, DomField>();
  const highlights = domHighlights(scroller);
  function* ranges(state: Paint) {
    const { matches, current, all } = state;
    if (all) {
      const box = scroller.getBoundingClientRect();
      for (const key of matches.fields.keys()) {
        const field = fields.get(key)!;
        let window: [number, number] = [0, Infinity];
        if (matches.total > 1200) {
          const rect = field.parent.getBoundingClientRect();
          if (rect.bottom < box.top || rect.top > box.bottom) continue;
          if (field.text.length > 1024) window = field.visible(box.top, box.bottom);
        }
        for (const hit of matches.within(key, ...window))
          yield { range: field.range(hit.from, hit.to), current: hit.index === current.index };
      }
    } else yield { range: fields.get(current.key)!.range(current.from, current.to), current: true };
  }
  return {
    fields() {
      fields = readFields(root, exclude);
      return fields.values();
    },
    selection() {
      const selection = window.getSelection();
      return selection && root.contains(selection.anchorNode) && root.contains(selection.focusNode)
        ? selection.toString()
        : "";
    },
    paint(state, reveal) {
      if (!state) {
        highlights.clear();
        return;
      }
      const { key, from, to } = state.current;
      if (reveal) revealRange(fields.get(key)!.range(from, to), scroller);
      highlights.paint(() => ranges(state));
    },
    finish() {
      root.tabIndex = -1;
      root.focus({ preventScroll: true });
    },
  };
}
