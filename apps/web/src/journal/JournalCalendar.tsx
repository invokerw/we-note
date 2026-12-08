import { CalendarOutlined, LeftOutlined, RightOutlined } from "@ant-design/icons";
import { Button } from "antd";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { monthDays } from "./calendar";
import { journalPath } from "./files";
import type { JournalPreferences } from "./preferences";
import "./journal.css";

const weekdays = ["一", "二", "三", "四", "五", "六", "日"];
function localDate(date: Date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(n => String(n).padStart(2, "0")).join("-");
}

export default function JournalCalendar({ preferences, active, disabled, open }: {
  preferences: JournalPreferences;
  active: string;
  disabled: boolean;
  open: (path: string) => Promise<boolean>;
}) {
  const id = useId();
  const [today, setToday] = useState(() => localDate(new Date()));
  const [browsed, setBrowsed] = useState<string>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const running = useRef(false);
  const period = browsed ?? today.slice(0, 7);
  const [year, month] = period.split("-").map(Number);
  const { visible, directory } = preferences;
  const dates = useMemo(() => visible ? monthDays(year, month) : [], [visible, year, month]);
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
  function toggle() {
    try { preferences.setVisible(!visible); setError(""); }
    catch (e) { setError(String(e)); }
  }
  async function pick(key: string) {
    if (running.current || disabled) return;
    running.current = true;
    setPending(true);
    setError("");
    try {
      if (await open(journalPath(directory, key)) && key.length === 10 && !key.startsWith(period))
        setBrowsed(key.slice(0, 7));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      running.current = false;
      setPending(false);
    }
  }
  function noteButton(key: string, kind: string) {
    return {
      "aria-label": `打开 ${key} ${kind}`,
      "aria-pressed": active === journalPath(directory, key),
      disabled: pending || disabled,
      onClick: () => void pick(key),
    };
  }
  const toggleLabel = visible ? "隐藏日历" : "显示日历";
  return <section className="journal-calendar" aria-label="日记日历" aria-busy={pending}>
    <div className="journal-toolbar">
      <Button type="text" size="small" icon={<CalendarOutlined />} title={toggleLabel} aria-label={toggleLabel}
        aria-expanded={visible} aria-controls={visible ? id : undefined} onClick={toggle}>
        {visible ? undefined : "日历"}
      </Button>
      {visible && <>
        <Button type="text" size="small" className="journal-period" title="打开月记" {...noteButton(period, "月记")}>{month}月</Button>
        <Button type="text" size="small" className="journal-period" title="打开年记" {...noteButton(String(year), "年记")}>{year}</Button>
        <span className="journal-quarter">(Q{Math.ceil(month / 3)})</span>
        <div className="journal-navigation">
          <Button type="text" size="small" icon={<LeftOutlined />} title="上个月" aria-label="上个月" disabled={pending} onClick={() => shift(-1)} />
          <Button type="text" size="small" title="回到本月" disabled={pending} onClick={() => { setBrowsed(undefined); setError(""); }}>今天</Button>
          <Button type="text" size="small" icon={<RightOutlined />} title="下个月" aria-label="下个月" disabled={pending} onClick={() => shift(1)} />
        </div>
      </>}
    </div>
    {visible && <div id={id} className="journal-grid" role="group" aria-label={`${year} 年 ${month} 月`}>
      {weekdays.map(day => <span className="journal-weekday" key={day} aria-hidden="true">{day}</span>)}
      {dates.map(({ key, day, label, detail, duty, special }) =>
        <Button type="text" className="journal-date" key={key} {...noteButton(key, "日记")} title={detail}
          aria-description={detail} aria-current={key === today ? "date" : undefined}
          data-outside={!key.startsWith(period) || undefined}>
          <span className="journal-number">{day}{duty && <sup data-duty={duty}>{duty}</sup>}</span>
          <small data-special={special || undefined}>{label.length > 2 ? label.replace(/节$/, "") : label}</small>
        </Button>)}
    </div>}
    {error && <p className="journal-error" role="alert">{error}</p>}
  </section>;
}
