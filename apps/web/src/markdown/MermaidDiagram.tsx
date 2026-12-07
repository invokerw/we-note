import { useEffect, useState } from "react";
import { useColorScheme } from "../appearance";

let nextDiagramId = 0;
export function MermaidDiagram({ source, editing = false }: { source: string; editing?: boolean }) {
  const [result, set] = useState({ url: "", error: "" });
  const scheme = useColorScheme();
  useEffect(() => {
    let active = true;
    let url = "";
    set({ url: "", error: "" });
    async function render() {
      if (!source.trim()) return;
      const { default: mermaid } = await import("mermaid");
      if (!active) return;
      mermaid.initialize({
        startOnLoad: false,
        theme: scheme === "dark" ? "dark" : "default",
        securityLevel: "strict",
        htmlLabels: false,
        suppressErrorRendering: true,
        secure: [
          "securityLevel",
          "startOnLoad",
          "htmlLabels",
          "maxTextSize",
          "maxEdges",
          "dompurifyConfig",
          "suppressErrorRendering",
        ],
      });
      const { svg } = await mermaid.render(`wenote-diagram-${++nextDiagramId}`, source);
      if (active) {
        url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
        set({ url, error: "" });
      }
    }
    // Let a burst of edits settle before enqueuing a diagram in Mermaid's renderer.
    const timer = window.setTimeout(() => {
      render().catch((e) => {
        if (active) {
          const detail = e instanceof Error ? e.message : String(e);
          set({ url: "", error: `无法绘制 Mermaid 图表。${detail}` });
        }
      });
    }, editing ? 180 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [source, scheme, editing]);
  return result.url ? (
    <img className="diagram" alt="Mermaid 图表" src={result.url} />
  ) : (
    <span role="status">{result.error || (source.trim() ? "正在绘图…" : "输入 Mermaid 代码后显示图表。")}</span>
  );
}
