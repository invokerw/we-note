import { useEffect, useState } from "react";
import { ExpandOutlined } from "@ant-design/icons";
import { diagramImage, type DiagramImage } from "./mermaidImage";
import { useDiagramTheme } from "./mermaidTheme";
import { MermaidViewer } from "./MermaidViewer";
import "./mermaid.css";

let nextDiagramId = 0;
// initialize() modifies global settings. Serialize it with render() so that a
// theme change or another diagram can't replace the config halfway through.
let queue = Promise.resolve();

export function MermaidDiagram({ source, editing = false, zoom = true }: {
  source: string;
  editing?: boolean;
  zoom?: boolean;
}) {
  const [image, setImage] = useState<DiagramImage>();
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const { theme, value } = useDiagramTheme();
  useEffect(() => {
    let active = true;
    let url = "";
    setImage(undefined);
    setError("");
    async function render() {
      if (!active || !source.trim()) return;
      const { default: mermaid } = await import("mermaid");
      if (!active) return;
      mermaid.initialize({
        startOnLoad: false,
        theme,
        securityLevel: "strict",
        htmlLabels: false,
        suppressErrorRendering: true,
        secure: [...(mermaid.mermaidAPI.defaultConfig.secure ?? []), "htmlLabels", "dompurifyConfig"],
      });
      const { svg } = await mermaid.render(`wenote-diagram-${++nextDiagramId}`, source);
      if (active) {
        const result = diagramImage(svg, mermaid.mermaidAPI.getConfig().theme ?? theme);
        url = result.url;
        setImage(result);
      }
    }
    const timer = window.setTimeout(() => {
      queue = queue.then(render).catch((e) => {
        if (active) setError(`无法绘制 Mermaid 图表。${e instanceof Error ? e.message : String(e)}`);
      });
    }, editing ? 180 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [source, theme, editing]);
  const status = error || (source.trim() ? "正在绘图…" : "输入 Mermaid 代码后显示图表。");
  const diagram = image && <img className="diagram" alt="Mermaid 图表" src={image.url} draggable={false} />;
  if (!zoom && diagram) return diagram;
  return <>
    {image ? <button className="mermaid-open" type="button" aria-haspopup="dialog" aria-label="全屏查看 Mermaid 图表" title="全屏查看"
      onMouseDown={event => event.preventDefault()}
      onClick={event => { event.stopPropagation(); setOpen(true); }}>
      {diagram}
      <ExpandOutlined aria-hidden />
    </button> : <span role="status">{status}</span>}
    {open && <MermaidViewer image={image} status={status} theme={value} close={() => setOpen(false)} />}
  </>;
}
