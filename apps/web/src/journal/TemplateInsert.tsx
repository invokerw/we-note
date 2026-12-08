import { Button, Dropdown } from 'antd';
import { useEffect, useRef, useState } from 'react';
import type { RichWriting } from '../markdown/crepeSource';
import { snippets } from './templates';

type Insertion = ReturnType<RichWriting['insertion']> | undefined;
export function TemplateInsert({capture}: {capture: () => Insertion}) {
  const bookmark = useRef<Insertion>(undefined);
  const [open, setOpen] = useState(false);
  useEffect(() => () => bookmark.current?.cancel?.(), []);
  useEffect(() => {
    if (!open) return;
    function back(event: Event) { event.preventDefault(); toggle(false); }
    window.addEventListener('wenote-choice-back', back);
    return () => window.removeEventListener('wenote-choice-back', back);
  }, [open]);
  function toggle(next: boolean) {
    bookmark.current?.cancel?.();
    bookmark.current = next ? capture() : undefined;
    setOpen(next);
  }
  return <div className="template-insert"><Dropdown open={open} onOpenChange={(next, info) => {
    if (info.source === 'trigger') toggle(next);
  }} trigger={['click']} menu={{style:{maxHeight:'64dvh', overflowY:'auto'}, items:snippets.map(([label, code]) => ({key:code,
    label:<span className="template-snippet">{label}<code>{`{{ ${code} }}`}</code></span>})),
    onClick:({key}) => { bookmark.current?.(`{{ ${key} }}`); toggle(false); }}}>
    <Button type="text" size="small">插入变量或函数</Button>
  </Dropdown></div>;
}
