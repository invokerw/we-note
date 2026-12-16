import type MindElixir from "mind-elixir";
import type { MindData } from "./mindFile";
import { getColorScheme, subscribeAppearance } from "../appearance";
import { appearance, copyNodeLooks, editAppearance, markers, nodeLook, palettes, presetTheme, removeNodeLooks, themePreset, visitNodes, type Appearance, type Line, type MapNode, type Preset } from "./mindAppearance";

type Topic = MindElixir["currentNodes"][number];
export type Preview = { preset: Preset; palette?: string };
type Points = Parameters<MindElixir["generateMainBranch"]>[0] | Parameters<MindElixir["generateSubBranch"]>[0];

function connector(kind: Line, p: Points, horizontalPadding: number) {
  const down = p.direction === "down";
  const left = p.direction === "lhs";
  // Sub-line geometry describes padded wrappers. The first-level parent has no padding.
  const childInset = "isFirst" in p ? horizontalPadding : 0;
  const parentInset = "isFirst" in p && !p.isFirst ? horizontalPadding : 0;
  const x1 = down ? p.pL + p.pW / 2 : left ? p.pL + parentInset : p.pL + p.pW - parentInset;
  const x2 = down ? p.cL + p.cW / 2 : left ? p.cL + p.cW - childInset : p.cL + childInset;
  const y1 = down ? p.pT + p.pH : p.pT + p.pH / 2;
  const y2 = down ? p.cT : p.cT + p.cH / 2;
  const start = "M " + x1 + " " + y1;
  const end = " L " + x2 + " " + y2;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  if (kind === "straight") return start + end;
  if (kind === "curve") return start + (down
    ? " C " + x1 + " " + my + " " + x2 + " " + my
    : " C " + mx + " " + y1 + " " + mx + " " + y2) + " " + x2 + " " + y2;
  const radius = kind === "rounded" ? Math.min(8, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2) : 0;
  const rx = Math.sign(x2 - x1) * radius, ry = Math.sign(y2 - y1) * radius;
  if (down) return start + " V " + (my - ry) + " Q " + x1 + " " + my + " " + (x1 + rx) + " " + my +
    " H " + (x2 - rx) + " Q " + x2 + " " + my + " " + x2 + " " + (my + ry) + end;
  return start + " H " + (mx - rx) + " Q " + mx + " " + y1 + " " + mx + " " + (y1 + ry) +
    " V " + (y2 - ry) + " Q " + mx + " " + y2 + " " + (mx + rx) + " " + y2 + end;
}

function inkOn(fill?: string) {
  if (!fill || !/^#[0-9a-f]{6}$/i.test(fill)) return;
  const [r, g, b] = [1, 3, 5].map(i => {
    const n = parseInt(fill.slice(i, i + 2), 16) / 255;
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#141414" : "#ffffff";
}

function decorate(topic: Topic, map: ReturnType<typeof appearance>) {
  const node = topic.nodeObj, look = nodeLook(map, node.id);
  if (look.shape) topic.dataset.mindShape = look.shape;
  else delete topic.dataset.mindShape;
  if (look.radius !== undefined) topic.style.setProperty("--mind-radius", look.radius + "px");
  else topic.style.removeProperty("--mind-radius");
  const ink = inkOn(node.style?.background);
  if (ink && !node.style?.color) topic.style.color = ink;
  const selected = (Array.isArray(look.markers) ? look.markers : []).map(id => markers.get(id)).filter(m => !!m);
  let strip = topic.querySelector<HTMLElement>(":scope > .mind-markers");
  if (!selected.length) { strip?.remove(); return; }
  const signature = selected.map(m => m.id).join(" ");
  if (strip?.dataset.markers === signature) return;
  if (!strip) { strip = document.createElement("span"); strip.className = "mind-markers"; topic.append(strip); }
  strip.dataset.markers = signature;
  strip.replaceChildren(...selected.map(m => {
    const badge = document.createElement("span");
    badge.className = "mind-marker";
    badge.setAttribute("role", "img");
    badge.setAttribute("aria-label", m.label);
    badge.title = m.label;
    badge.style.setProperty("--marker-color", m.color);
    if (m.progress !== undefined) badge.style.setProperty("--marker-progress", m.progress + "%");
    badge.textContent = m.symbol;
    return badge;
  }));
}

// Capture the native copy source before Mind Elixir replaces all IDs.
// Register before init so its own history records the updated index in the same operation.
export function trackNodeLooks(mind: MindElixir) {
  let sources: MapNode[] = [];
  let sourceMap: Appearance | undefined, clipboard: Appearance | undefined;
  const mime = "application/x-wenote-mind-appearance";
  function writeClipboard(event: ClipboardEvent) {
    if (!mind.currentNodes.length || (event.target as HTMLElement)?.isContentEditable) return;
    const map = appearance(mind), byNode = Object.create(null);
    for (const topic of mind.currentNodes) visitNodes(topic.nodeObj, n => {
      if (map.byNode && Object.hasOwn(map.byNode, n.id)) byNode[n.id] = map.byNode[n.id];
    });
    if (Object.keys(byNode).length) event.clipboardData?.setData(mime, JSON.stringify({ version: 1, byNode }));
  }
  mind.container.addEventListener("copy", writeClipboard, true);
  mind.container.addEventListener("cut", writeClipboard, true);
  mind.container.addEventListener("paste", event => {
    const value = event.clipboardData?.getData(mime);
    try {
      const map = value && JSON.parse(value);
      clipboard = map?.version === 1 && map.byNode && typeof map.byNode === "object" ? map : undefined;
    } catch { clipboard = undefined; }
    queueMicrotask(() => { clipboard = undefined; });
  }, true);
  const copy = mind.copyNodes.bind(mind);
  mind.copyNodes = async (from, to) => {
    sources = from.map(topic => topic.nodeObj);
    sourceMap = clipboard ?? appearance(mind);
    try { return await copy(from, to); } finally { sources = []; sourceMap = undefined; }
  };
  mind.bus.addListener("operation", op => {
    const map = appearance(mind);
    if (op.name === "copyNodes" && sourceMap?.byNode) {
      op.target.forEach((node, i) => {
        if (sources[i]) copyNodeLooks(editAppearance(mind), sources[i], node, sourceMap);
      });
      mind.linkDiv();
    }
    if (op.name === "removeNodes") for (const root of op.target)
      visitNodes(root, node => removeNodeLooks(map, [node.id]));
  });
}

export function appearanceView(mind: MindElixir) {
  let preview: Preview | null = null;
  let scheme = getColorScheme();
  let disposed = false;
  const originalMeta = structuredClone(mind.meta);
  const nativeString = mind.getDataString.bind(mind);
  mind.getDataString = () => {
    const text = nativeString();
    if (!mind.isFocusMode || mind.tempDirection == null) return text;
    const doc: MindData = JSON.parse(text);
    doc.direction = mind.tempDirection;
    return JSON.stringify(doc);
  };
  let renderingTheme: MindElixir["theme"] | undefined;
  const nativeDraw = mind.linkDiv.bind(mind);
  function restorePalette() {
    if (renderingTheme) { mind.theme = renderingTheme; renderingTheme = undefined; }
  }
  // The engine colors branches in screen order. Supply the file-order palette only
  // while drawing, and restore the document before any save/find listener can read it.
  mind.bus.addListener("linkDiv", restorePalette);
  mind.linkDiv = wrapper => {
    const map = appearance(mind);
    const preset = preview?.preset ?? themePreset(map.preset, mind.theme.name);
    const rainbow = preview?.palette ? true : map.rainbow;
    const palette = rainbow
      ? (palettes.find(p => p.id === (preview?.palette ?? map.palette)) ?? palettes[0])[scheme]
      : preset?.[scheme].palette ?? mind.theme.palette;
    const topics = mind.nodes.querySelectorAll<Topic>(".me-tpc[data-nodeid]");
    for (const topic of topics) decorate(topic, map);
    const branches = mind.nodes.querySelectorAll<Topic>(".me-main > .me-wrapper > .me-parent > .me-tpc");
    if (preset || rainbow !== undefined) {
      const order = new Map(mind.nodeData.children?.map((n, i) => [n.id, i]));
      const colors = Array.from(branches, (node, i) => palette[(rainbow === false ? 0 : order.get(node.nodeObj.id) ?? i) % palette.length]);
      renderingTheme = mind.theme;
      mind.theme = { ...mind.theme, palette: colors.length ? colors : palette };
    }
    try { nativeDraw(wrapper); } finally { restorePalette(); }
    for (const topic of branches) if (topic.nodeObj.style?.border) topic.style.border = topic.nodeObj.style.border;
  };

  function skin() {
    const map = appearance(mind);
    const saved = mind.theme;
    const preset = preview?.preset ?? themePreset(map.preset, saved.name);
    const container = mind.container;
    // Clear the manual overrides before Mind Elixir writes normal-priority theme values on iOS.
    if (!map.background) {
      container.style.removeProperty("--bgcolor");
      container.style.removeProperty("--color");
    }
    if (preset) {
      const theme = presetTheme(preset, scheme);
      mind.changeTheme({ ...saved, ...theme, cssVar: { ...saved.cssVar, ...theme.cssVar } }, false);
    } else mind.changeTheme(saved, false);
    mind.theme = saved;
    container.classList.toggle("mind-preset-theme", !!preset || !!map.preset);
    if (map.background) {
      container.style.setProperty("--bgcolor", map.background, "important");
      const ink = inkOn(map.background);
      if (ink) container.style.setProperty("--color", ink, "important");
    }
    for (const [axis, gap] of [["x", map.gapX], ["y", map.gapY]] as const)
      if (gap !== undefined) for (const level of ["main", "node"])
        container.style.setProperty("--" + level + "-gap-" + axis, gap + "px");
    if (map.line) {
      const line = map.line;
      const padding = parseFloat(getComputedStyle(container).getPropertyValue("--node-gap-x")) || 0;
      const draw = (p: Points) => connector(line, p, padding);
      mind.generateMainBranch = draw;
      mind.generateSubBranch = draw;
    }
  }
  function restore(doc: MindData, selection: string[]) {
    preview = null;
    const focusId = mind.isFocusMode ? mind.nodeData.id : null;
    // refresh(data) handles the tree but leaves theme, direction and missing meta in place.
    if (doc.direction !== undefined) mind.direction = doc.direction;
    if (doc.theme) mind.changeTheme(doc.theme, false);
    mind.meta = doc.meta;
    mind.refresh(doc);
    if (focusId) {
      visitNodes(mind.nodeData, node => {
        if (node.id !== focusId) return;
        mind.nodeDataBackup = mind.nodeData;
        mind.nodeData = node;
        mind.isFocusMode = true;
        mind.tempDirection = mind.direction;
        mind.direction = 1;
      });
      if (mind.isFocusMode) mind.refresh();
    }
    const ids = new Set(selection);
    const visible = Array.from(mind.nodes.querySelectorAll<Topic>(".me-tpc[data-nodeid]")).filter(t => ids.has(t.nodeObj.id));
    if (visible.length) mind.selectNodes(visible);
  }
  mind.bus.addListener("refresh", skin);
  const detach = mind.historyStack?.register("wenoteAppearance", (entry, direction) =>
    restore(direction === "undo" ? entry.before : entry.after, entry.meta.selection));
  skin();
  mind.linkDiv();
  const unsubscribe = subscribeAppearance(() => {
    const next = getColorScheme();
    if (next === scheme) return;
    scheme = next;
    skin();
    mind.linkDiv();
  });
  return {
    mind,
    preview(value: Preview | null) {
      if (disposed || (!value && !preview)) return;
      preview = value;
      skin();
      mind.linkDiv();
    },
    apply(update: (doc: MindData) => void) {
      const before = mind.getData(), after = structuredClone(before);
      update(after);
      const map = after.meta?.wenoteAppearance as Appearance | undefined;
      if (map?.version === 1) {
        if (map.byNode) {
          for (const [id, look] of Object.entries(map.byNode))
            if (!Object.values(look).some(v => v !== undefined)) delete map.byNode[id];
          if (!Object.keys(map.byNode).length && !originalMeta?.wenoteAppearance?.byNode) delete map.byNode;
        }
        if (!originalMeta?.wenoteAppearance && Object.keys(map).length === 1) delete after.meta!.wenoteAppearance;
        if (after.meta && !Object.keys(after.meta).length && !originalMeta) delete after.meta;
      }
      if (JSON.stringify(after) === JSON.stringify(before)) {
        preview = null; skin(); mind.linkDiv(); return;
      }
      const selection = mind.currentNodes.map(t => t.nodeObj.id);
      restore(after, selection);
      mind.historyStack?.push("wenoteAppearance", before, after, { selection });
    },
    dispose() {
      disposed = true;
      unsubscribe();
      detach?.();
      mind.linkDiv = nativeDraw;
      mind.getDataString = nativeString;
      mind.bus.removeListener("linkDiv", restorePalette);
      mind.bus.removeListener("refresh", skin);
    },
  };
}
export type AppearanceView = ReturnType<typeof appearanceView>;
