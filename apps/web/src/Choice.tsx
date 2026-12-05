import { useEffect, useState } from 'react';
import { Select, type SelectProps } from 'antd';

export default function Choice<T extends string | number>(props: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => { event.preventDefault(); setOpen(false); };
    window.addEventListener('wenote-choice-back', close);
    return () => window.removeEventListener('wenote-choice-back', close);
  }, [open]);
  return <Select<T> {...props} virtual={false} className={['wenote-choice', props.className].filter(Boolean).join(' ')} open={open} onOpenChange={setOpen}
    onInputKeyDown={event => {
      if (open && event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }
    }}
    getPopupContainer={props.getPopupContainer ?? ((trigger: HTMLElement) => trigger.closest<HTMLElement>('dialog[open], .ant-popover, .mind-settings') || document.body)} />;
}
