import { Button } from "antd";
import { CheckOutlined, CloseOutlined } from "@ant-design/icons";
import { useLayoutEffect, useRef } from "react";
import { markdownThemes, type MarkdownTheme } from "./themes";

export function MarkdownThemeCards({ value, trial, onSelect }: {
  value: MarkdownTheme; trial: MarkdownTheme | null; onSelect: (theme: MarkdownTheme) => void;
}) {
  return <div className="markdown-theme-cards" role="group" aria-label="内置正文样式">
    {markdownThemes.map(theme => {
      const status = theme.id === value ? "当前" : theme.id === trial ? "试用中" : "";
      return <button type="button" key={theme.id} className="markdown-theme-card" aria-label={theme.name + (status ? "，" + status : "")}
        aria-pressed={theme.id === (trial ?? value)} onClick={() => onSelect(theme.id)}>
        <span className="document-mode markdown-card-sample" data-markdown-theme={theme.id} aria-hidden="true">
          <strong>读书笔记</strong>
          <span>本周摘录 <span className="note-inline-tag"><span className="note-tag-prefix">#</span>论语</span></span>
          <q>温故而知新</q>
          <span><em>阅读清单</em> · <code>index</code></span>
        </span>
        <span className="markdown-card-label">{theme.name}<small>{theme.id === value && <CheckOutlined />} {status}</small></span>
      </button>;
    })}
  </div>;
}

export function ThemeActions({ apply, cancel }: { apply: () => void; cancel: () => void }) {
  return <span className="markdown-theme-actions">
    <Button onClick={cancel}>取消</Button><Button type="primary" onClick={apply}>应用</Button>
  </span>;
}

export function MarkdownThemePanel({ drawer, width, value, trial, choose, close, apply }: {
  drawer: boolean; width: number; value: MarkdownTheme; trial: MarkdownTheme | null;
  choose: (theme: MarkdownTheme) => void; close: () => void; apply: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!drawer || !element) return;
    element.showModal();
    return () => element.close();
  }, [drawer]);
  const content = <>
    <header><strong>正文样式</strong><Button type="text" aria-label="关闭正文样式面板" icon={<CloseOutlined />} onClick={close} /></header>
    <p>页面背景跟随应用外观。</p>
    <MarkdownThemeCards value={value} trial={trial} onSelect={choose} />
    {trial && <footer><ThemeActions apply={apply} cancel={close} /></footer>}
  </>;
  return drawer
    ? <dialog className="markdown-theme-panel" style={{ width: Math.min(320, width - 20) }} aria-label="正文样式" ref={dialog}
        onClick={event => { if (event.target === dialog.current && event.clientX < dialog.current!.getBoundingClientRect().left) close(); }}
        onCancel={event => { event.preventDefault(); close(); }}>{content}</dialog>
    : <aside className="markdown-theme-panel" aria-label="正文样式">{content}</aside>;
}
