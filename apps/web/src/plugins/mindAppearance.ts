import type { MindData } from "./mindFile.ts";
import type { ColorScheme } from "../appearance";

export type MapNode = MindData["nodeData"];
export type MapTheme = NonNullable<MindData["theme"]>;
export type Shape = "underline" | "rectangle" | "rounded" | "pill";
export type Line = "curve" | "straight" | "elbow" | "rounded";
export type Border = { style?: string; color?: string; width?: number };
export type NodeLook = {
  shape?: Shape;
  radius?: number;
  border?: Border;
  originalBorder?: string;
  markers?: string[];
};
export type Appearance = {
  version: number;
  preset?: string;
  background?: string;
  rainbow?: boolean;
  palette?: string;
  line?: Line;
  gapX?: number;
  gapY?: number;
  byNode?: Record<string, NodeLook>;
};

export function appearance(doc: Pick<MindData, "meta">): Appearance {
  return doc.meta?.wenoteAppearance ?? { version: 1 };
}
export function editAppearance(doc: MindData): Appearance {
  const meta = doc.meta ??= {};
  return meta.wenoteAppearance ??= { version: 1 };
}
export function nodeLook(map: Appearance, id: string): NodeLook {
  return map.byNode && Object.hasOwn(map.byNode, id) ? map.byNode[id] : {};
}
export function editLook(map: Appearance, id: string): NodeLook {
  const items = map.byNode ??= Object.create(null);
  if (!Object.hasOwn(items, id)) Object.defineProperty(items, id, { value: {}, enumerable: true, configurable: true, writable: true });
  return items[id];
}
export function visitNodes(node: MapNode, visit: (node: MapNode) => void) {
  visit(node);
  node.children?.forEach(child => visitNodes(child, visit));
}
export function removeNodeLooks(map: Appearance, ids: Iterable<string>) {
  if (map.byNode) for (const id of ids) delete map.byNode[id];
}
export function copyNodeLooks(map: Appearance, from: MapNode, to: MapNode, source = map) {
  if (!source.byNode) return;
  if (Object.hasOwn(source.byNode, from.id)) {
    Object.defineProperty(map.byNode ??= Object.create(null), to.id, {
      value: structuredClone(source.byNode[from.id]), enumerable: true, configurable: true, writable: true,
    });
  }
  from.children?.forEach((child, i) => {
    const copy = to.children?.[i];
    if (copy) copyNodeLooks(map, child, copy, source);
  });
}

export type PresetColors = { paper: string; root: string; node: string; ink: string; palette: string[] };
export type Preset = { id: string; name: string } & Record<ColorScheme, PresetColors>;
export const presets: Preset[] = [
  {
    id: "classic", name: "经典",
    light: { paper: "#f6f6f6", root: "#4c4f69", node: "#ffffff", ink: "#414552", palette: ["#6994c2", "#cc8497", "#70a789", "#aa89c9"] },
    dark:  { paper: "#111720", root: "#384663", node: "#202a39", ink: "#e3e8f1", palette: ["#8eb8e3", "#e5a4b8", "#99c9af", "#bba3dc"] },
  }, {
    id: "night", name: "靛蓝",
    light: { paper: "#f1f4fc", root: "#435682", node: "#dfe6f7", ink: "#364569", palette: ["#5c70ad", "#4e8681", "#aa6583", "#886ba7"] },
    dark:  { paper: "#232735", root: "#465681", node: "#343c51", ink: "#eef1fb", palette: ["#9aaeff", "#80c6ba", "#efabbd", "#c3a1db"] },
  }, {
    id: "teal", name: "青绿",
    light: { paper: "#f2faf8", root: "#145b54", node: "#d9eee7", ink: "#194d48", palette: ["#137b72", "#40958a", "#56a9a3", "#639d7b"] },
    dark:  { paper: "#122522", root: "#22675e", node: "#203c36", ink: "#ddf3e9", palette: ["#60c8ba", "#84d5bd", "#72bdcc", "#a0c98a"] },
  }, {
    id: "berry", name: "莓果",
    light: { paper: "#fff3f5", root: "#8d2e51", node: "#f8dce6", ink: "#76334d", palette: ["#b74b6b", "#d47b91", "#976096", "#c36785"] },
    dark:  { paper: "#2d1b24", root: "#803b58", node: "#472937", ink: "#f7e1eb", palette: ["#eb8aa9", "#edabb9", "#cd9ad1", "#da93b7"] },
  }, {
    id: "sun", name: "暖阳",
    light: { paper: "#fff8e9", root: "#8b510e", node: "#ffe7ab", ink: "#694710", palette: ["#ce8b21", "#e0a33d", "#c87540", "#b29838"] },
    dark:  { paper: "#292216", root: "#76511c", node: "#42351f", ink: "#f4e8cc", palette: ["#deb064", "#f0c27d", "#e69970", "#cdb665"] },
  }, {
    id: "wisteria", name: "紫藤",
    light: { paper: "#f6f2fc", root: "#5a4487", node: "#e7dcf6", ink: "#4d3b70", palette: ["#8964b5", "#a484c9", "#8179b7", "#a96da2"] },
    dark:  { paper: "#241e30", root: "#644d87", node: "#382e49", ink: "#eae0f7", palette: ["#bc99e1", "#ccb0e9", "#aaa2dd", "#d7a4d0"] },
  },
];
export function themePreset(id: string | undefined, name: string) {
  if (id) return presets.find(p => p.id === id);
  if (name === "Latte") return presets[0];
  if (name === "夜色" || name === "Dark") return presets.find(p => p.id === "night");
  return presets.find(p => p.name === name);
}
export const palettes = [
  { id: "garden", name: "花园", light: ["#167d76", "#ca6c61", "#7886bf", "#ae8b35", "#9b6ca7", "#559361"],
    dark: ["#59bfaf", "#ec998e", "#a9b4ec", "#dcba66", "#d2a1dc", "#91c99a"] },
  { id: "ocean", name: "海岸", light: ["#247685", "#39959b", "#69ac9c", "#5c92ae", "#4f82a4"],
    dark: ["#67b5ca", "#78c9cb", "#a0d3bc", "#91c1df", "#82b1d6"] },
  { id: "sunset", name: "落日", light: ["#b75866", "#cd7856", "#d79b3d", "#a26c96", "#876da9"],
    dark: ["#e78d9b", "#efa883", "#edbe70", "#d49bc6", "#b09ad7"] },
];
export function presetTheme(preset: Preset, scheme: ColorScheme): MapTheme {
  const p = preset[scheme];
  return { name: preset.name, type: scheme, palette: [...p.palette], cssVar: {
    "--bgcolor": p.paper, "--color": p.ink, "--main-color": p.ink, "--main-bgcolor": p.node,
    "--main-bgcolor-transparent": p.node, "--root-bgcolor": p.root, "--root-color": "#ffffff",
    "--root-border-color": "transparent", "--selected": p.palette[0], "--accent-color": p.palette[0],
    "--panel-color": p.ink, "--panel-bgcolor": p.node, "--panel-border-color": p.palette[0],
  } };
}
export function choosePreset(doc: MindData, preset: Preset) {
  editAppearance(doc).preset = preset.id;
  doc.theme = presetTheme(preset, "light");
}

type Marker = { id: string; label: string; symbol: string; color: string; progress?: number };
type Group = { id: string; name: string; single: boolean; items: Marker[] };
const colors = [
  ["red", "红", "#c44455"], ["orange", "橙", "#b77210"], ["blue", "蓝", "#456cb8"],
  ["purple", "紫", "#9457a3"], ["green", "绿", "#358354"], ["teal", "青", "#27888f"],
];
const group = (id: string, name: string, single: boolean, items: [string, string, string, string][]): Group =>
  ({ id, name, single, items: items.map(([key, label, symbol, color]) => ({ id: id + "-" + key, label, symbol, color })) });
const colored = (id: string, name: string, symbol: string, noun: string) =>
  group(id, name, false, colors.map(([key, label, color]) => [key, label + noun, symbol, color]));
const sequence = (id: string, name: string, labels: string[], values: string[]) =>
  group(id, name, true, labels.map((label, i) => [String(i + 1), label, values[i], colors[i % colors.length][2]]));
export const markerGroups: Group[] = [
  sequence("priority", "优先级", Array.from({ length: 10 }, (_, i) => "优先级 " + (i + 1)), Array.from({ length: 10 }, (_, i) => String(i + 1))),
  { id: "progress", name: "进度", single: true, items: Array.from({ length: 9 }, (_, i) => ({
    id: "progress-" + i * 12.5, label: "进度 " + i * 12.5 + "%", symbol: i === 8 ? "✓" : "", color: "#32845e", progress: i * 12.5,
  })) },
  colored("flag", "旗帜", "⚑", "旗"), colored("star", "星星", "★", "星"), colored("person", "头像", "👤︎", "色头像"),
  group("arrow", "箭头", false, [["left", "向左", "←"], ["right", "向右", "→"], ["up", "向上", "↑"], ["down", "向下", "↓"], ["both", "左右", "↔"], ["cycle", "循环", "↻"]].map(([id, label, icon]) => [id, label, icon, "#a96329"])),
  sequence("month", "月份", Array.from({ length: 12 }, (_, i) => (i + 1) + "月"), Array.from({ length: 12 }, (_, i) => String(i + 1))),
  sequence("weekday", "星期", Array.from("一二三四五六日", day => "星期" + day), Array.from("一二三四五六日")),
  group("symbol", "符号", false, [["heart", "喜欢", "♥"], ["done", "完成", "✓"], ["question", "疑问", "?"], ["alert", "注意", "!"], ["idea", "想法", "✦"], ["plus", "新增", "+"]].map(([id, label, icon], i) => [id, label, icon, colors[i][2]])),
];
export const markers = new Map(markerGroups.flatMap(g => g.items.map(m => [m.id, m] as const)));
export function toggleMarker(map: Appearance, ids: string[], group: Group, marker: string) {
  const remove = ids.every(id => nodeLook(map, id).markers?.includes(marker));
  for (const id of ids) {
    const look = editLook(map, id);
    const existing = look.markers ?? [];
    if (!remove && existing.includes(marker)) continue;
    const next = existing.filter(key => key !== marker && (remove || !group.single || !group.items.some(item => item.id === key)));
    if (!remove) next.push(marker);
    if (next.length) look.markers = next;
    else delete look.markers;
  }
}

// Keep a native border for older clients and the original shorthand for per-field inheritance.
export function setBorder<K extends keyof Border>(node: MapNode, look: NodeLook, field: K, value: Border[K]) {
  if (!look.border && value === undefined) return;
  if (!look.border && node.style?.border !== undefined) look.originalBorder = node.style.border;
  const overrides = look.border ??= {};
  if (value === undefined) delete overrides[field];
  else overrides[field] = value;
  const style = node.style ??= {};
  if (!Object.keys(overrides).length) {
    if (look.originalBorder === undefined) delete style.border;
    else style.border = look.originalBorder;
    delete look.border;
    delete look.originalBorder;
    return;
  }
  const base = borderParts(look.originalBorder);
  style.border = [String(overrides.width ?? base.width ?? 1) + "px", overrides.style ?? base.style ?? "solid",
    overrides.color ?? base.color ?? "currentColor"].join(" ");
}
export function borderParts(value?: string): Border {
  const match = value?.match(/^(?:(\d+(?:\.\d+)?)px\s+)?(none|solid|dashed|dotted|double)(?:\s+(.+))?$/i);
  return match ? { width: match[1] ? Number(match[1]) : undefined, style: match[2], color: match[3] } : {};
}
