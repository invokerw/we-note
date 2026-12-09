import type MindElixir from "mind-elixir";

export type MindData = ReturnType<MindElixir["getData"]>;
export const mindSuffix = ".mind.json";
export function isMindMap(path: string) {
  return path.toLowerCase().endsWith(mindSuffix);
}

export function readMindMap(source: string): MindData {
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
    return value;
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
