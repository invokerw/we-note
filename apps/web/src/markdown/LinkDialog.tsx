import { Button, Input } from "antd";
import { useLayoutEffect, useRef, useState } from "react";

export function LinkDialog({ initial, insert, close }: {
  initial: string; insert: (value: string) => void; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [label, setLabel] = useState(initial), [url, setUrl] = useState("");
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return <dialog className="markdown-link-dialog" ref={dialog} aria-label="插入链接" onCancel={e => { e.preventDefault(); close(); }}>
    <form onSubmit={e => {
      e.preventDefault();
      if (!url.trim()) return;
      const target = url.trim().replace(/[\s<>()\\]/g, char => encodeURIComponent(char).replace("(", "%28").replace(")", "%29"));
      const text = (label.trim() || url.trim()).replace(/([\\\[\]*_`~])/g, "\\$1").replace(/\s*\n\s*/g, " ");
      insert("[" + text + "](" + target + ")");
      close();
    }}>
      <strong>插入链接</strong>
      <label>显示文字<Input value={label} onChange={e => setLabel(e.target.value)} /></label>
      <label>链接地址<Input autoFocus required value={url} onChange={e => setUrl(e.target.value)} /></label>
      <footer><Button onClick={close}>取消</Button><Button type="primary" htmlType="submit" disabled={!url.trim()}>插入</Button></footer>
    </form>
  </dialog>;
}
