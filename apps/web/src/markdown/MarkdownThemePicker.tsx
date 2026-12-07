import { Button } from "antd";
import { CheckOutlined, CloseOutlined } from "@ant-design/icons";
import { useLayoutEffect, useRef } from "react";
import { markdownThemes, type MarkdownTheme } from "./themes";

export function MarkdownThemeCards({ value, trial, onSelect }: {
  value: MarkdownTheme; trial: MarkdownTheme | null; onSelect: (theme: MarkdownTheme) => void;
}) {
  return <div className="markdown-theme-cards" role="group" aria-label="内置主题">
    {markdownThemes.map(theme => {
      const status = theme.id === value ? "当前" : theme.id === trial ? "试用中" : "";
      return <button type="button" key={theme.id} className="markdown-theme-card" aria-label={theme.name + (status ? "，" + status : "")}
        aria-pressed={theme.id === (trial ?? value)} onClick={() => onSelect(theme.id)}>
        <span className="document-mode markdown-card-sample" data-markdown-theme={theme.id} aria-hidden="true">
          <strong>阅读索引</strong><span>整理今天的笔记。</span><span><em>相关笔记</em> · <code>index</code></span>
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
    <header><strong>Markdown 主题</strong><Button type="text" aria-label="关闭主题面板" icon={<CloseOutlined />} onClick={close} /></header>
    <p>应用于我的 Markdown 笔记</p>
    <MarkdownThemeCards value={value} trial={trial} onSelect={choose} />
    {trial && <footer><ThemeActions apply={apply} cancel={close} /></footer>}
  </>;
  return drawer
    ? <dialog className="markdown-theme-panel" style={{ width: Math.min(320, width - 20) }} aria-label="Markdown 主题" ref={dialog}
        onClick={event => { if (event.target === dialog.current && event.clientX < dialog.current!.getBoundingClientRect().left) close(); }}
        onCancel={event => { event.preventDefault(); close(); }}>{content}</dialog>
    : <aside className="markdown-theme-panel" aria-label="Markdown 主题">{content}</aside>;
}
