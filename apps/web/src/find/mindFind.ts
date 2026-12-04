import type MindElixir from "mind-elixir";
import { domHighlights } from "./dom";
import type { Field, FindSurface, Paint } from "./matches";

type Node = MindElixir["nodeData"];
type Topic = MindElixir["currentNodes"][number];
type Part = Field & {
  owners: string[];
  kind: "topic" | "note" | "tag" | "summary" | "arrow";
  id: string;
  tag?: number;
};

// Join overlapping context windows so repeated hits in a long note remain
// individually addressable without making the entire note a canvas label.
function excerpt(text: string, hits: Iterable<{ from: number; to: number }>) {
  const spans: { from: number; to: number; offset: number }[] = [];
  for (const hit of hits) {
    const from = Math.max(0, hit.from - 32),
      to = Math.min(text.length, hit.to + 32);
    const last = spans.at(-1);
    if (last && from <= last.to) last.to = Math.max(last.to, to);
    else spans.push({ from, to, offset: 0 });
  }
  let label = "";
  for (const span of spans) {
    if (span.from) label += "…";
    span.offset = label.length - span.from;
    label += text.slice(span.from, span.to);
  }
  if (spans.length && spans.at(-1)!.to < text.length) label += "…";
  return { label, spans };
}

export type MindNote = { id: string; host: HTMLElement; text: string };
export function mindSurface(mind: MindElixir, showNotes: (notes: MindNote[]) => void) {
  const highlights = domHighlights(mind.container);
  const parts = new Map<string, Part>(),
    nodes = new Map<string, Node>(),
    parent = new Map<string, string>();
  const manualFolds = new Set<string>();
  let expanded = new Set<string>(),
    displayedRoot = mind.nodeData;
  let drawing = false,
    state: Paint | null = null,
    frame = 0;
  let lastOwners: string[] = [],
    renderedNotes: MindNote[] = [];
  const mapRoot = () => (mind.isFocusMode ? mind.nodeDataBackup : mind.nodeData);
  function* fields(): Generator<Part> {
    parts.clear();
    nodes.clear();
    parent.clear();
    function part(kind: Part["kind"], id: string, text: string, owners: string[], tag?: number) {
      const field = { key: JSON.stringify([kind, id, tag]), kind, id, text, owners, tag };
      parts.set(field.key, field);
      return field;
    }
    function* visit(node: Node): Generator<Part> {
      nodes.set(node.id, node);
      yield part("topic", node.id, node.topic, [node.id]);
      if (node.note) yield part("note", node.id, node.note, [node.id]);
      for (const [i, tag] of (node.tags || []).entries())
        yield part("tag", node.id, typeof tag === "string" ? tag : tag.text, [node.id], i);
      for (const child of node.children || []) {
        parent.set(child.id, node.id);
        yield* visit(child);
      }
    }
    yield* visit(mapRoot());
    for (const s of mind.summaries) {
      const owners =
        nodes
          .get(s.parent)
          ?.children?.slice(s.start, s.end + 1)
          .map((n) => n.id) || [];
      if (s.label) yield part("summary", s.id, s.label, owners);
    }
    for (const a of mind.arrows) if (a.label) yield part("arrow", a.id, a.label, [a.from, a.to]);
  }
  let topics: Map<string, Topic> | undefined;
  function topic(id: string) {
    topics ??= new Map(
      Array.from(mind.nodes.querySelectorAll<Topic>(".me-tpc[data-nodeid]"), (el) => [
        el.nodeObj.id,
        el,
      ]),
    );
    return topics.get(id);
  }
  function layout(root: Node, open: Set<string>) {
    const originalRoot = mind.nodeData;
    const selection = mind.currentNodes.map((t) => t.nodeObj.id);
    const temporary = [...open]
      .map((id) => nodes.get(id))
      .filter((n): n is Node => n?.expanded === false);
    // Present the expanded paths for the synchronous layout pass only. The bus,
    // undo manager, save/export and subsequent user edits see the original model.
    try {
      mind.nodeData = root;
      for (const n of temporary) n.expanded = true;
      mind.layout();
      topics = undefined;
    } finally {
      for (const n of temporary) n.expanded = false;
      mind.nodeData = originalRoot;
    }
    mind.clearSelection();
    const visible = selection.map(topic).filter((el): el is Topic => !!el);
    if (visible.length) mind.selectNodes(visible);
    displayedRoot = root;
    expanded = open;
  }
  function paint(next: Paint | null, reveal: boolean, force = false) {
    if (!next && !state) return;
    drawing = true;
    topics = undefined;
    try {
      const keys = next ? (next.all ? [...next.matches.fields.keys()] : [next.current.key]) : [];
      const open = new Set<string>(),
        notes = new Map<string, ReturnType<typeof excerpt>>();
      let root = mind.nodeData;
      const focusId = mind.isFocusMode ? root.id : null;
      for (const key of keys) {
        const part = parts.get(key);
        if (!part) continue;
        if (part.kind === "note" && next)
          notes.set(part.id, excerpt(part.text, next.all ? next.matches.within(key) : [next.current]));
        for (const owner of part.owners) {
          let inside = owner === focusId;
          for (let id = parent.get(owner); id; id = parent.get(id)) {
            if (nodes.get(id)?.expanded === false && !manualFolds.has(id)) open.add(id);
            if (id === focusId) inside = true;
          }
          if (focusId && !inside) root = mapRoot();
        }
      }
      const relayout =
        force ||
        root !== displayedRoot ||
        open.size !== expanded.size ||
        [...open].some((id) => !expanded.has(id));
      if (relayout) layout(root, open);
      let resized = relayout;
      for (const note of mind.nodes.querySelectorAll<HTMLElement>(".note-find-mind-note")) {
        if (!notes.has(note.dataset.owner!)) {
          note.remove();
          resized = true;
        }
      }
      const labels: MindNote[] = [];
      for (const [id, snippet] of notes) {
        const node = topic(id);
        if (!node) continue;
        let note = node.querySelector<HTMLElement>(".note-find-mind-note");
        if (!note) {
          note = document.createElement("span");
          note.dataset.owner = id;
          note.className = "note-find-mind-note";
          node.append(note);
          resized = true;
        }
        labels.push({ id, host: note, text: snippet.label });
      }
      if (
        labels.length !== renderedNotes.length ||
        labels.some(
          (label, i) => label.host !== renderedNotes[i].host || label.text !== renderedNotes[i].text,
        )
      ) {
        renderedNotes = labels;
        showNotes(labels);
      }
      if (resized) {
        const originalRoot = mind.nodeData;
        try {
          mind.nodeData = root;
          mind.linkDiv();
        } finally {
          mind.nodeData = originalRoot;
        }
      }
      if (!next) {
        highlights.clear();
        manualFolds.clear();
        state = null;
        for (let id: string | undefined = lastOwners[0]; id; id = parent.get(id)) {
          const visible = topic(id);
          if (visible) {
            mind.scrollIntoView(visible);
            break;
          }
        }
        lastOwners = [];
        return;
      }
      state = next;
      const elements = new Map<string, HTMLElement>();
      for (const key of keys) {
        const part = parts.get(key);
        if (!part) continue;
        let element: HTMLElement | null | undefined;
        if (part.kind === "summary" || part.kind === "arrow") {
          const prefix = part.kind === "summary" ? "label-s-" : "label-a-";
          element = mind.labelContainer.querySelector<HTMLElement>("#" + CSS.escape(prefix + part.id));
        } else {
          const node = topic(part.id);
          element =
            part.kind === "topic"
              ? node?.text
              : part.kind === "note"
                ? node?.querySelector(".note-find-mind-note > span")
                : (node?.tags?.children[part.tag!] as HTMLElement);
        }
        if (element) elements.set(key, element);
      }
      lastOwners = parts.get(next.current.key)?.owners || [];
      const target = elements.get(next.current.key);
      if (reveal && target) mind.scrollIntoView(target);
      highlights.paint(function* () {
        const box = mind.container.getBoundingClientRect();
        for (const [key, el] of elements) {
          const text = el.firstChild;
          if (!(text instanceof Text)) continue;
          if (next.matches.total > 1200) {
            const rect = el.getBoundingClientRect();
            if (
              rect.bottom < box.top ||
              rect.top > box.bottom ||
              rect.right < box.left ||
              rect.left > box.right
            )
              continue;
          }
          const part = parts.get(key),
            spans = part?.kind === "note" ? notes.get(part.id)?.spans : undefined;
          let slice = 0;
          for (const hit of next.all ? next.matches.within(key) : [next.current]) {
            while (spans && slice + 1 < spans.length && spans[slice].to <= hit.from) slice++;
            const offset = spans?.[slice]?.offset ?? 0;
            if (hit.to + offset > text.length || hit.from + offset < 0) continue;
            const range = new Range();
            range.setStart(text, hit.from + offset);
            range.setEnd(text, hit.to + offset);
            yield { range, current: hit.index === next.current.index };
          }
        }
      });
    } finally {
      drawing = false;
    }
  }
  function userFold(e: MouseEvent) {
    const toggle = e.target instanceof Element && e.target.closest(".me-epd");
    if (!state || !toggle) return;
    const id = (toggle.previousElementSibling as Topic).nodeObj.id;
    if (expanded.has(id)) {
      e.stopImmediatePropagation();
      manualFolds.add(id);
      paint(state, false);
    } else if (toggle.classList.contains("minus")) manualFolds.add(id);
    else manualFolds.delete(id);
  }
  function afterLayout() {
    if (state && !drawing && !frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (state && !mind.nodes.querySelector("#input-box")) paint(state, false, true);
      });
  }
  mind.container.addEventListener("click", userFold, true);
  mind.bus.addListener("linkDiv", afterLayout);
  mind.bus.addListener("move", highlights.schedule);
  mind.bus.addListener("scale", highlights.schedule);
  mind.map.addEventListener("transitionend", highlights.schedule);
  const surface: FindSurface = {
    fields,
    paint,
    finish() {
      mind.container.focus({ preventScroll: true });
    },
  };
  return {
    surface,
    get drawing() {
      return drawing;
    },
    notesReady() {
      if (!state) return;
      const actual = mind.nodeData;
      drawing = true;
      try {
        mind.nodeData = displayedRoot;
        mind.linkDiv();
      } finally {
        drawing = false;
        mind.nodeData = actual;
      }
      paint(state, false);
    },
    dispose() {
      cancelAnimationFrame(frame);
      highlights.clear();
      mind.container.removeEventListener("click", userFold, true);
      mind.map.removeEventListener("transitionend", highlights.schedule);
      mind.bus.removeListener("linkDiv", afterLayout);
      mind.bus.removeListener("move", highlights.schedule);
      mind.bus.removeListener("scale", highlights.schedule);
    },
  };
}
