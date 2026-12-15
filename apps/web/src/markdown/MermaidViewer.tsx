import { useContext, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "antd";
import {
  ApartmentOutlined, CloseOutlined, CompressOutlined, DownloadOutlined, MinusOutlined, PlusOutlined,
} from "@ant-design/icons";
import Choice from "../Choice";
import { diagramPng, diagramSvg, MermaidOutput, type DiagramImage } from "./mermaidImage";
import { diagramThemes, setDiagramTheme, type DiagramTheme } from "./mermaidTheme";
import { fit, gesture, moveView, type Point } from "./mermaidViewport";

function point(element: HTMLElement, event: { clientX: number; clientY: number }) {
  const box = element.getBoundingClientRect();
  return { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 };
}

export function MermaidViewer({ image, status, theme, close }: {
  image?: DiagramImage; status: string; theme: DiagramTheme; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const contacts = useRef(new Map<number, Point>());
  const [view, setView] = useState(fit);
  const [exporting, setExporting] = useState("");
  const [error, setError] = useState("");
  const output = useContext(MermaidOutput);
  useLayoutEffect(() => {
    const modal = dialog.current!, area = canvas.current!;
    modal.showModal();
    area.focus({ preventScroll: true });
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const pivot = point(area, event);
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? area.clientHeight : 1);
      setView(previous => moveView(previous, Math.exp(-delta * .002), pivot));
    };
    const back = (event: Event) => {
      // Choice consumes the first Android back press while its menu is open.
      if (modal.querySelector(".ant-select-open")) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      modal.dispatchEvent(new Event("cancel", { cancelable: true }));
    };
    area.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("wenote-choice-back", back, true);
    return () => {
      area.removeEventListener("wheel", wheel);
      window.removeEventListener("wenote-choice-back", back, true);
      modal.close();
    };
  }, []);
  const zoom = (factor: number) => setView(previous => moveView(previous, factor));
  async function download(format: "svg" | "png") {
    if (!image || exporting) return;
    setExporting(format);
    setError("");
    try {
      const blob = format === "svg" ? await diagramSvg(image) : await diagramPng(image);
      await output(`mermaid.${format}`, new Uint8Array(await blob.arrayBuffer()));
    } catch (e) {
      setError(`导出失败。${e instanceof Error ? e.message : String(e)}`);
    } finally { setExporting(""); }
  }
  const pointers = contacts.current;
  return createPortal(<dialog ref={dialog} className="mermaid-viewer" aria-label="Mermaid 图表查看器"
    onCancel={event => { event.preventDefault(); close(); }}>
    <div className="mermaid-actions">
      <strong><ApartmentOutlined /> Mermaid</strong>
      <span className="mermaid-theme-label">图表主题</span>
      <Choice<DiagramTheme> aria-label="图表主题" value={theme} options={[...diagramThemes]}
        onChange={setDiagramTheme} title="本机图表主题，源码指定的主题优先" />
      {(["svg", "png"] as const).map(format => (
        <Button key={format} icon={<DownloadOutlined />} aria-label={`导出 ${format.toUpperCase()}`}
          disabled={!image || !!exporting} loading={exporting === format} onClick={() => download(format)}>
          {format.toUpperCase()}
        </Button>
      ))}
      <Button type="text" icon={<CloseOutlined />} aria-label="关闭查看器" title="关闭 (Esc)" onClick={close} />
    </div>
    {error && <div className="mermaid-error" role="alert">{error}</div>}
    <div ref={canvas} className="mermaid-canvas" tabIndex={0} role="region" aria-label="图表画布"
      onKeyDown={event => {
        if (event.key === "+" || event.key === "=") zoom(1.25);
        else if (event.key === "-") zoom(.8);
        else if (event.key === "0") setView(fit);
        else return;
        event.preventDefault();
      }}
      onPointerDown={event => {
        if (event.button !== 0 || pointers.size >= 2) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        pointers.set(event.pointerId, point(event.currentTarget, event));
      }}
      onPointerMove={event => {
        if (!pointers.has(event.pointerId)) return;
        const before = gesture(pointers);
        pointers.set(event.pointerId, point(event.currentTarget, event));
        const after = gesture(pointers);
        setView(previous => moveView(previous, after.distance / before.distance, before.middle, after.middle));
      }}
      onLostPointerCapture={event => { pointers.delete(event.pointerId); }}>
      {image ? <img alt="全屏 Mermaid 图表" src={image.url} draggable={false}
        style={{ backgroundColor: image.background, transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }} />
        : <span role="status">{status}</span>}
    </div>
    <div className="mermaid-zoom">
      <Button type="text" icon={<MinusOutlined />} aria-label="缩小" title="缩小 (-)" disabled={view.scale <= .1} onClick={() => zoom(.8)} />
      <output>{Math.round(view.scale * 100)}%</output>
      <Button type="text" icon={<PlusOutlined />} aria-label="放大" title="放大 (+)" disabled={view.scale >= 8} onClick={() => zoom(1.25)} />
      <Button type="text" aria-label="适应画布" icon={<CompressOutlined />} onClick={() => setView(fit)}>适应画布</Button>
    </div>
  </dialog>, document.body);
}
