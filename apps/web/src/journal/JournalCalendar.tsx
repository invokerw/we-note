import { CalendarOutlined, LeftOutlined, RightOutlined } from "@ant-design/icons";
import { Button } from "antd";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { monthDays } from "./calendar";
import { journalPath, localDate } from "./files";
import type { JournalPreferences } from "./preferences";
import "./journal.css";

const weekdays = ["一", "二", "三", "四", "五", "六", "日"];
const shortcuts = [
  {label: "今日", kind: "日记", length: 10},
  {label: "今月", kind: "月记", length: 7},
  {label: "今年", kind: "年记", length: 4},
];
export default function JournalCalendar({ preferences, active, disabled, open }: {
  preferences: JournalPreferences;
  active: string;
  disabled: boolean;
  open: (path: string, period: string) => Promise<boolean>;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [today, setToday] = useState(() => localDate(new Date()));
  const [browsed, setBrowsed] = useState<string>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const running = useRef(false);
  const period = browsed ?? today.slice(0, 7);
  const [year, month] = period.split("-").map(Number);
  const { directory, formats } = preferences;
  const dates = useMemo(() => expanded ? monthDays(year, month) : [], [expanded, year, month]);
  useLayoutEffect(() => {
    if (!expanded) return;
    const anchor = trigger.current!;
    const panel = popup.current!;
    const noteList = anchor.closest(".layout")?.querySelector(".note-list-pane");
    // Modern webviews lift the panel above clipped sidebars and modal directory drawers.
    // Older webviews use the same fixed panel and the same dismissal handlers.
    panel.showPopover?.();
    const margin = 8;
    function position() {
      const rect = anchor.getBoundingClientRect();
      if (!rect.width || rect.bottom < 0 || rect.top > innerHeight) { setExpanded(false); return; }
      const above = rect.top - panel.offsetHeight - margin;
      const top = above >= margin ? above : Math.min(rect.bottom + margin, innerHeight - panel.offsetHeight - margin);
      const listRect = noteList?.getBoundingClientRect();
      const rightEdge = listRect && listRect.width && listRect.right >= rect.right ? listRect.right : innerWidth;
      panel.style.maxWidth = `${Math.max(0, rightEdge - margin * 2)}px`;
      panel.style.left = `${Math.max(margin, Math.min(rect.left, rightEdge - panel.offsetWidth - margin))}px`;
      panel.style.top = `${Math.max(margin, top)}px`;
    }
    position();
    const focusTarget = panel.querySelector<HTMLElement>('[aria-current="date"]:enabled') ?? panel.querySelector<HTMLElement>("button:enabled");
    focusTarget?.focus({preventScroll:true});
    const observer = new ResizeObserver(position);
    observer.observe(panel);
    observer.observe(anchor);
    if (noteList) observer.observe(noteList);
    function back(event: Event) {
      event.preventDefault();
      setExpanded(false);
      anchor.focus({preventScroll:true});
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      back(event);
    }
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !panel.contains(event.target) && !anchor.contains(event.target)) setExpanded(false);
    }
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape, true);
    window.addEventListener("wenote-choice-back", back);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      observer.disconnect();
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape, true);
      window.removeEventListener("wenote-choice-back", back);
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [expanded]);
  useEffect(() => {
    let timer: number;
    function refresh() {
      const now = new Date();
      setToday(localDate(now));
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      clearTimeout(timer);
      timer = window.setTimeout(refresh, midnight.getTime() - now.getTime());
    }
    refresh();
    window.addEventListener("focus", refresh);
    return () => { clearTimeout(timer); window.removeEventListener("focus", refresh); };
  }, []);
  function shift(months: number) {
    setError("");
    setBrowsed(localDate(new Date(year, month - 1 + months, 1)).slice(0, 7));
  }
  async function pick(key: string) {
    if (running.current || disabled) return;
    setExpanded(false);
    running.current = true;
    setPending(true);
    setError("");
    try {
      await open(journalPath(directory, key, formats), key);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      running.current = false;
      setPending(false);
    }
  }
  function noteButton(key: string) {
    return {
      "aria-pressed": active === journalPath(directory, key, formats),
      disabled: pending || disabled,
      onClick: () => void pick(key),
    };
  }
  function toggle() {
    setBrowsed(undefined);
    setError("");
    setExpanded(value => !value);
  }
  const toggleLabel = expanded ? "隐藏日历" : "显示日历";
  return <section className="journal-calendar" aria-label="日记日历" aria-busy={pending}>
    <div className="journal-shortcuts">
      {shortcuts.map(({label, kind, length}) => {
        const key = today.slice(0, length);
        return <Button key={label} icon={label === "今日" ? <CalendarOutlined aria-hidden="true" /> : undefined} type="text" size="small" {...noteButton(key)} title={`打开 ${key} ${kind}`}>{label}</Button>;
      })}
      <Button type="text" size="small" ref={trigger} className="journal-toggle" icon={<CalendarOutlined aria-hidden="true" />}
        title={toggleLabel} aria-label={toggleLabel} aria-haspopup="dialog" aria-expanded={expanded} aria-controls={expanded ? id : undefined} onClick={toggle} />
    </div>
    {expanded && <div ref={popup} id={id} popover={typeof HTMLElement.prototype.showPopover === "function" ? "manual" : undefined}
      role="dialog" aria-label="日记月历" className="journal-popup">
      <div className="journal-toolbar">
        <Button type="text" size="small" className="journal-period" title="打开年记" aria-label={`打开 ${year} 年记`} {...noteButton(String(year))}>{year}年</Button>
        <Button type="text" size="small" className="journal-period" title="打开月记" aria-label={`打开 ${period} 月记`} {...noteButton(period)}>{month}月</Button>
        <div className="journal-navigation">
          <Button type="text" size="small" icon={<LeftOutlined />} title="上个月" aria-label="上个月" disabled={pending} onClick={() => shift(-1)} />
          <Button type="text" size="small" title="回到本月" disabled={pending} onClick={() => { setBrowsed(undefined); setError(""); }}>今天</Button>
          <Button type="text" size="small" icon={<RightOutlined aria-hidden="true" />} title="下个月" aria-label="下个月" disabled={pending} onClick={() => shift(1)} />
        </div>
      </div>
      <div className="journal-grid" role="group" aria-label={`${year} 年 ${month} 月`}>
        {weekdays.map(day => <span className="journal-weekday" key={day} aria-hidden="true">{day}</span>)}
        {dates.map(({ key, day, label, detail, duty, special }) =>
          <Button type="text" className="journal-date" key={key} {...noteButton(key)} title={detail}
            aria-label={`打开 ${key} 日记`} aria-description={detail} aria-current={key === today ? "date" : undefined}
            data-outside={!key.startsWith(period) || undefined}>
            <span className="journal-number">{day}{duty && <sup data-duty={duty}>{duty}</sup>}</span>
            <small data-special={special || undefined}>{label.length > 2 ? label.replace(/节$/, "") : label}</small>
          </Button>)}
      </div>
    </div>}
    {error && <p className="journal-error" role="alert">{error}</p>}
  </section>;
}
