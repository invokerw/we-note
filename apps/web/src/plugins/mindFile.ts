import type MindElixir from "mind-elixir";

export type MindData = ReturnType<MindElixir["getData"]>;
export const mindSuffix = ".mind.json";
export function isMindMap(path: string) {
  return path.toLowerCase().endsWith(mindSuffix);
}

// Mind Elixir applies styles directly to DOM elements. Public previews only
// need literal formatting and inline images, never arbitrary CSS or remote URLs.
const sharedStyles = new Set([
  "fontSize", "fontFamily", "fontWeight", "color", "background", "width", "border", "textDecoration",
  "stroke", "strokeWidth", "strokeDasharray", "opacity", "labelColor",
]);
function styleLiteral(value: unknown) {
  return typeof value === "number" || (typeof value === "string" &&
    /^(?:[\w#.,% -]+|rgba?\([\d.,% ]+\))$/i.test(value));
}

function sharedField(key: string, value: unknown) {
  if (key === "className") return undefined;
  if (key === "image") {
    const url = (value as { url?: unknown } | null)?.url;
    if (typeof url !== "string" || !/^data:image\/(?:png|jpeg|gif|webp);base64,/i.test(url)) return undefined;
  }
  if ((key === "style" || key === "cssVar") && value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).filter(([name, v]) =>
      (key === "cssVar" ? /^--[a-z-]+$/.test(name) : sharedStyles.has(name)) && styleLiteral(v)));
  }
  if ((key === "background" || key === "branchColor") && !styleLiteral(value)) return undefined;
  if (key === "palette" && Array.isArray(value)) return value.filter(styleLiteral);
  return value;
}

export function readMindMap(source: string, { shared = false } = {}): MindData {
  const data = JSON.parse(source.replace(/^\uFEFF/, ""), (key, value) => {
    if (
      ["dangerouslySetInnerHTML", "__proto__"].includes(key) ||
      (key === "parent" && typeof value !== "string")
    )
      throw Error("导图包含不支持的字段");
    if (
      key === "hyperLink" &&
      value &&
      !/^(https?:\/\/|mailto:|#)/i.test(value)
    )
      throw Error("导图链接地址无效");
    return shared ? sharedField(key, value) : value;
  });
  const seen = new Set<string>();
  function check(node: MindData["nodeData"], depth: number) {
    if (
      !node ||
      typeof node.topic !== "string" ||
      typeof node.id !== "string" ||
      !node.id ||
      seen.has(node.id) ||
      depth > 128 ||
      seen.size >= 10000
    )
      throw Error("导图节点无效或超过大小限制");
    seen.add(node.id);
    node.children?.forEach((child) => check(child, depth + 1));
  }
  check(data?.nodeData, 0);
  return data;
}

export type MindImages = {
  links: () => Promise<Record<string, string>>;
  load: (url: string) => Promise<string>;
};

// Mind Elixir uses these URLs only for rendering. Its native data retains the original references.
export async function resolveMindImages(data: MindData, images: MindImages, resolved: Map<string, string>) {
  const references = new Set<string>();
  function visit(node: MindData["nodeData"]) {
    if (node.image?.url && !node.image.url.startsWith("data:")) references.add(node.image.url);
    node.children?.forEach(visit);
  }
  visit(data.nodeData);
  if (!references.size) return;
  const links = await images.links();
  const pending = [...references].filter(ref => Object.hasOwn(links, ref));
  for (let i = 0; i < pending.length; i += 6) {
    await Promise.allSettled(pending.slice(i, i + 6).map(async ref => resolved.set(ref, await images.load(links[ref]))));
  }
}
