import { createContext } from "react";
import { browserExport } from "../plugins/archive";

export const MermaidOutput = createContext(browserExport);

function svgRoot(source: string) {
  const root = new DOMParser().parseFromString(source, "image/svg+xml").documentElement;
  if (!(root instanceof SVGSVGElement)) throw Error("图表的 SVG 格式无效。");
  return root;
}

function svgBlob(root: SVGSVGElement, background: string) {
  root.style.backgroundColor = background;
  return new Blob([new XMLSerializer().serializeToString(root)], { type: "image/svg+xml" });
}

// Mermaid uses responsive percentages. Give the standalone file a real size
// so image viewers and PNG encoders don't fall back to a 300 × 150 viewport.
export function diagramImage(source: string, theme: string) {
  const root = svgRoot(source);
  const bounds = root.viewBox.baseVal;
  const width = Math.ceil(bounds.width || root.width.baseVal.value);
  const height = Math.ceil(bounds.height || root.height.baseVal.value);
  if (!(width > 0 && height > 0)) throw Error("图表尺寸无效。");
  root.setAttribute("width", String(width));
  root.setAttribute("height", String(height));
  root.style.removeProperty("max-width");
  const background = theme.includes("dark") ? "#1c2029" : "#ffffff";
  const svg = svgBlob(root, "transparent");
  return { svg, width, height, background, url: URL.createObjectURL(svg) };
}
export type DiagramImage = ReturnType<typeof diagramImage>;

// Keep the inline diagram transparent and add its own canvas only for standalone exports.
export async function diagramSvg({ svg, background }: DiagramImage) {
  return svgBlob(svgRoot(await svg.text()), background);
}

export async function diagramPng({ svg, width, height, background }: DiagramImage) {
  // A self-contained data URL also works for SVG labels inside foreignObject.
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(await svg.text());
  await image.decode();
  const canvas = document.createElement("canvas");
  // Limit memory on mobile when the source contains a very large diagram.
  const ratio = Math.min(2, 8192 / Math.max(width, height), Math.sqrt(16_000_000 / (width * height)));
  canvas.width = Math.max(1, Math.floor(width * ratio));
  canvas.height = Math.max(1, Math.floor(height * ratio));
  const context = canvas.getContext("2d");
  if (!context) throw Error("设备无法创建导出画布。");
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => {
    if (blob) resolve(blob);
    else reject(Error("生成 PNG 失败，请尝试导出 SVG。"));
  }, "image/png"));
}
