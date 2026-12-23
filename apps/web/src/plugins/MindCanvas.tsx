import { FindBinding, useFindMessage } from "../find/binding";
import { createPortal } from "react-dom";
import { Button, Tabs, Typography } from "antd";
import { AimOutlined, CloseOutlined, MinusOutlined, PlusOutlined } from "@ant-design/icons";
import { mindSurface, type MindNote } from "../find/mindFind";
import { useContext, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import MindElixir from "mind-elixir";
import {
  MindMenu,
  MindDetailDialog,
  type Detail,
  type FileActions,
  type MindMenuTarget,
  type Topic,
} from "./MindMenu";
import "mind-elixir/style";
import { readMindMap, resolveMindImages, type MindImages } from "./mindFile";
import { appearanceView, trackNodeLooks, type AppearanceView } from "./mindAppearanceView";
import { MindToolbar, type PanelTab } from "./MindToolbar";
import { MindLayoutSettings, MindThemeSettings } from "./MindMapSettings";
import { MindNodeSettings } from "./MindNodeSettings";
import "./mindAppearance.css";

type Props = FileActions & {
  source: string;
  shared?: boolean;
  images?: MindImages;
  change?: (source: string) => void;
  select?: (id: string) => void;
};
export default function MindCanvas({
  source,
  shared = false,
  images,
  change,
  select,
  exportFile,
}: Props) {
  const find = useContext(FindBinding);
  const host = useRef<HTMLDivElement>(null);
  const [notes, showNotes] = useState<MindNote[]>([]);
  const findView = useRef<ReturnType<typeof mindSurface> | null>(null);
  useLayoutEffect(() => { findView.current?.notesReady(); }, [notes]);
  const canvas = useRef<MindElixir | null>(null);
  const autoFit = useRef(false);
  function fitSharedMap(mind: MindElixir) {
    mind.scaleFit();
    // scaleFit emits the same scale event as a manual zoom.
    autoFit.current = true;
  }
  const [view, setView] = useState<AppearanceView | null>(null);
  const [tab, setTab] = useState<PanelTab | null>(null);
  const [compact, setCompact] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const section = useRef<HTMLElement>(null), opener = useRef<HTMLElement | null>(null);
  function closeSettings() {
    setTab(null);
    const target = opener.current, id = target?.dataset.nodeid;
    requestAnimationFrame(() => {
      const node = id && canvas.current?.nodes.querySelector<HTMLElement>('[data-nodeid="' + CSS.escape(id) + '"]');
      const focus = node || (target?.isConnected ? target : canvas.current?.container);
      if (focus?.matches(".me-tpc")) focus.tabIndex = -1;
      focus?.focus({ preventScroll: true });
    });
  }
  function openSettings(next: PanelTab) {
    const node = canvas.current?.currentNode;
    const from = document.activeElement;
    if (!tab) opener.current = from instanceof HTMLElement && from.closest(".mind-tools") ? from : node || canvas.current?.container || null;
    setTab(next);
  }
  useLayoutEffect(() => {
    if (!host.current || !section.current) return;
    const observer = new ResizeObserver(() => {
      setCompact((host.current?.clientWidth ?? 0) < 540);
      setDrawer((section.current?.clientWidth ?? 0) < 680);
    });
    observer.observe(host.current);
    observer.observe(section.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!tab) return;
    const panel = section.current?.querySelector<HTMLElement>(".mind-settings");
    panel?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus({ preventScroll: true });
    const back = (e: Event) => { e.preventDefault(); closeSettings(); };
    window.addEventListener("wenote-mind-settings-back", back);
    return () => window.removeEventListener("wenote-mind-settings-back", back);
  }, [tab]);
  const callbacks = useRef({ change, select, images });
  callbacks.current = { change, select, images };
  const [error, report] = useState("");
  useFindMessage(error ? "正文不可用" : undefined);
  const [menu, setMenu] = useState<MindMenuTarget | null>(null);
  const [detail, setDetail] = useState<{ node: Topic; kind: Detail } | null>(
    null,
  );
  const touch = useRef<{
    x: number;
    y: number;
    target: EventTarget;
    start: number;
  } | null>(null);
  function openMenu(
    mind: MindElixir,
    target: EventTarget | null,
    x: number,
    y: number,
  ) {
    if (
      !(target instanceof Element) ||
      target.closest("#input-box, button, .mind-elixir-toolbar")
    )
      return;
    const node = target.closest<Topic>(".me-tpc");
    if (node && !mind.currentNodes.includes(node)) mind.selectNode(node);
    setMenu({ node, x, y });
  }
  const editable = !!change;
  useEffect(() => {
    let active = true;
    let instance: MindElixir | undefined;
    let disconnect: (() => void) | undefined;
    let cleanupView: (() => void) | undefined;
    report("");
    setMenu(null);
    setDetail(null);
    setView(null);
    setTab(null);
    const mount = document.createElement("div");
    mount.className = "mind-host";
    host.current!.replaceChildren(mount);
    const imageURLs = new Map<string, string>();
    async function open() {
      const data = readMindMap(source, { shared });
      if (callbacks.current.images) await resolveMindImages(data, callbacks.current.images, imageURLs).catch(() => {});
      if (!active) return;
      const mind = new MindElixir({
        el: mount,
        imageProxy: url => imageURLs.get(url) ?? url,
        theme: MindElixir.THEME,
        alignment: "nodes",
        editable,
        keypress: editable,
        contextMenu: false,
        toolBar: !shared,
        allowUndo: editable,
        newTopicName: "新主题",
      });
      instance = mind;
      trackNodeLooks(mind);
      const failure = await mind.init(data);
      if (!active) return;
      if (failure) throw failure;
      canvas.current = mind;
      const settings = appearanceView(mind);
      if (shared) {
        const keepView = () => { autoFit.current = false; };
        mind.bus.addListener("scale", keepView);
        mind.bus.addListener("move", keepView);
        fitSharedMap(mind);
      } else if (mount.clientWidth < 640) mind.scaleFit();
      const unsubscribe = mind.historyStack?.subscribe(redraw);
      let width = mount.clientWidth, height = mount.clientHeight;
      const resize = new ResizeObserver(() => {
        const nextWidth = mount.clientWidth, nextHeight = mount.clientHeight;
        if (nextWidth === width && nextHeight === height) return;
        if (shared && autoFit.current && nextWidth && nextHeight) fitSharedMap(mind);
        else if (width && height && nextWidth && nextHeight) mind.move((nextWidth - width) / 2, (nextHeight - height) / 2);
        width = nextWidth; height = nextHeight;
      });
      resize.observe(mount);
      const full = mount.querySelector<HTMLElement>(".mind-elixir-toolbar #fullscreen");
      if (full) full.onclick = () => {
        if (document.fullscreenElement === section.current) void document.exitFullscreen();
        else void section.current?.requestFullscreen();
      };
      cleanupView = () => { resize.disconnect(); unsubscribe?.(); settings.dispose(); };
      setView(settings);
      if (editable)
        mind.bus.addListener("showContextMenu", (e) => {
          if (active) openMenu(mind, e.target, e.clientX, e.clientY);
        });
      if (callbacks.current.select) {
        for (const el of mount.querySelectorAll<HTMLElement>(
          ".me-tpc[data-nodeid]",
        )) {
          el.tabIndex = 0;
          el.setAttribute("role", "button");
          el.onkeydown = (e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              callbacks.current.select?.(el.dataset.nodeid!.slice(2));
            }
          };
        }
      }
      // Initialization can supply default themes and layout to a minimal file.
      const initial = mind.getDataString();
      const search = find && mindSurface(mind, showNotes);
      findView.current = search;
      if (find && search) {
        const detach = find.attach(search.surface);
        disconnect = () => { detach(); search.dispose(); };
      }
      let previous = initial;
      const update = () => {
        if (!active || !editable || search?.drawing) return;
        const next = mind.getDataString();
        if (next === previous) return;
        previous = next;
        find?.changed();
        callbacks.current.change?.(next === initial ? source : JSON.stringify({ ...data, ...JSON.parse(next) }));
      };
      mind.bus.addListener("operation", update);
      mind.bus.addListener("refresh", update);
      mind.bus.addListener("changeDirection", update);
      mind.bus.addListener("linkDiv", update);
      mind.bus.addListener("selectNodes", (nodes) => {
        if (active) redraw();
        const id = nodes[0]?.id || "";
        if (id) callbacks.current.select?.(id);
      });
      mind.bus.addListener("unselectNodes", () => { if (active) redraw(); });
    }
    const opened = open().catch((e) => {
      if (active) report(String(e));
    });
    return () => {
      active = false;
      findView.current = null;
      disconnect?.();
      cleanupView?.();
      canvas.current = null;
      void opened.then(() => {
        instance?.destroy();
        for (const url of imageURLs.values()) if (url.startsWith("blob:")) URL.revokeObjectURL(url);
      });
    };
  }, [source, editable, shared]);
  const mind = canvas.current;
  return (
    <section
      ref={section}
      className="native-mind"
      aria-label={editable ? "思维导图画布" : "导图预览"}
      onKeyDown={e => {
        if (e.key !== "Escape" || e.defaultPrevented || !tab || detail || menu) return;
        if (section.current?.querySelector('.ant-popover:not(.ant-popover-hidden), .ant-select-open, .ant-dropdown:not(.ant-dropdown-hidden)')) return;
        e.preventDefault(); e.stopPropagation(); closeSettings();
      }}
    >
      {notes.map(n => createPortal(<Typography.Text>{n.text}</Typography.Text>, n.host, n.id))}
      {error && (
        <div role="alert">
          {error}{" "}
          {exportFile && <button onClick={exportFile}>导出当前文件</button>}
        </div>
      )}
      <div className="mind-canvas-column" inert={!!tab && drawer}>
      {shared && mind && (
        <div className="share-map-tools" role="group" aria-label="导图缩放">
          <Button type="text" aria-label="适应画布" title="适应画布" icon={<AimOutlined />} onClick={() => fitSharedMap(mind)} />
          <Button type="text" aria-label="缩小" title="缩小" icon={<MinusOutlined />} onClick={() => mind.scale(mind.scaleVal - mind.scaleSensitivity)} />
          <Button type="text" aria-label="放大" title="放大" icon={<PlusOutlined />} onClick={() => mind.scale(mind.scaleVal + mind.scaleSensitivity)} />
        </div>
      )}
      {editable && view && <MindToolbar mind={view.mind} tab={tab} compact={compact}
        toggle={next => tab === next ? closeSettings() : openSettings(next)}
        details={(node, kind) => setDetail({ node, kind })} />}
      <div
        ref={host}
        className="mind-surface"
        onKeyDownCapture={(e) => {
          if (
            !editable ||
            !canvas.current ||
            !(e.key === "ContextMenu" || (e.shiftKey && e.key === "F10"))
          )
            return;
          e.preventDefault();
          e.stopPropagation();
          const target = canvas.current.currentNode || e.currentTarget;
          const box = target.getBoundingClientRect();
          openMenu(
            canvas.current,
            target,
            box.left + box.width / 2,
            box.top + box.height / 2,
          );
        }}
        onTouchStart={(e) => {
          if (!editable) return;
          const point = e.touches[0];
          touch.current =
            e.touches.length === 1
              ? {
                  x: point.clientX,
                  y: point.clientY,
                  target: e.target,
                  start: e.timeStamp,
                }
              : null;
        }}
        onTouchMove={(e) => {
          const start = touch.current,
            point = e.touches[0];
          if (
            start &&
            Math.hypot(point.clientX - start.x, point.clientY - start.y) > 8
          )
            touch.current = null;
        }}
        onTouchCancel={() => {
          touch.current = null;
        }}
        onTouchEnd={(e) => {
          const start = touch.current;
          touch.current = null;
          if (start && canvas.current && e.timeStamp - start.start >= 450) {
            openMenu(canvas.current, start.target, start.x, start.y);
          }
        }}
      />
      </div>
      {editable && view && tab && <>
        <button type="button" className="mind-settings-shade" aria-label="收起导图设置" onClick={closeSettings} />
        <aside className="mind-settings" aria-label="导图设置">
          <div className="mind-settings-head"><strong>导图设置</strong>
            <Button type="text" aria-label="关闭设置" icon={<CloseOutlined />} onClick={closeSettings} /></div>
          <Tabs size="small" activeKey={tab} onChange={v => setTab(v as PanelTab)} destroyOnHidden
            items={(["样式", "主题", "布局", "图标"] as const).map(label => ({ key: label, label,
              children: label === "主题" ? <MindThemeSettings view={view} /> : label === "布局"
                ? <MindLayoutSettings view={view} /> : <MindNodeSettings view={view} icons={label === "图标"} />,
            }))} />
        </aside>
      </>}
      {menu && mind && change && (
        <MindMenu
          mind={mind}
          target={menu}
          settings={openSettings}
          exportFile={exportFile}
          close={() => setMenu(null)}
          details={(node, kind) => setDetail({ node, kind })}
        />
      )}
      {detail && mind && (
        <MindDetailDialog
          mind={mind}
          {...detail}
          close={() => setDetail(null)}
        />
      )}
    </section>
  );
}
