import { useEffect, useState, type ReactNode } from "react";
import { Button, ColorPicker, InputNumber, Slider } from "antd";
import { UndoOutlined } from "@ant-design/icons";

export function Field({ label, reset, children }: { label: string; reset?: () => void; children: ReactNode }) {
  return <div className="mind-field">
    <div className="mind-field-label"><span>{label}</span>{reset && <Button type="text" size="small"
      aria-label={"重置" + label} title="恢复继承" icon={<UndoOutlined />} onClick={reset} />}</div>
    <div className="mind-field-value">{children}</div>
  </div>;
}
export function ColorField({ label, value, mixed = false, placeholder = "随主题", change }: {
  label: string; value?: string; mixed?: boolean; placeholder?: string; change: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const back = (e: Event) => { e.preventDefault(); setOpen(false); };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); back(e); }
    };
    window.addEventListener("keydown", escape, true);
    window.addEventListener("wenote-choice-back", back);
    return () => { window.removeEventListener("keydown", escape, true); window.removeEventListener("wenote-choice-back", back); };
  }, [open]);
  return <ColorPicker value={value === "transparent" ? undefined : value} open={open}
    onOpenChange={setOpen} disabledAlpha format="hex"
    getPopupContainer={target => target.closest<HTMLElement>(".mind-settings")!}
    onChangeComplete={color => change(color.toHexString())}>
    <Button aria-label={label} aria-expanded={open}><i className="mind-swatch" style={{ backgroundColor: value }} />
      {mixed ? "多个值" : value === "transparent" ? "透明" : value || placeholder}</Button>
  </ColorPicker>;
}
export function Pixels({ label, value, mixed = false, max, slider = false, change }: {
  label: string; value?: number; mixed?: boolean; max: number; slider?: boolean; change: (v?: number) => void;
}) {
  const [draft, setDraft] = useState<number | null>(value ?? null);
  useEffect(() => { setDraft(value ?? null); }, [value, mixed]);
  const commit = (v: number | null) => {
    const next = v === null ? undefined : Math.min(max, Math.max(0, Math.round(v)));
    if (next !== value || mixed) change(next);
  };
  return <div className="mind-pixels">
    {slider && <Slider aria-label={label + "滑杆"} min={0} max={max} value={draft ?? 0}
      onChange={setDraft} onChangeComplete={commit} />}
    <InputNumber aria-label={label} value={draft} min={0} max={max} precision={0} suffix="px"
      placeholder={mixed ? "多个值" : "继承"} onChange={setDraft}
      onBlur={() => commit(draft)} onPressEnter={e => {
        if (e.target instanceof HTMLInputElement) e.target.blur();
      }} />
  </div>;
}
