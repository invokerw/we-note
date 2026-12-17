import { CheckCircleFilled } from "@ant-design/icons";
import { Button } from "antd";
import { useEffect, useState } from "react";
import "./appIcon.css";

const icons = [
  ["red", "小红书"], ["orange", "小橙书"], ["yellow", "小黄书"], ["green", "小绿书"],
  ["cyan", "小青书"], ["blue", "小蓝书"], ["purple", "小紫书"], ["rainbow", "小彩书"],
] as const;

type Icon = (typeof icons)[number][0];
type Selection = { id: Icon; platform: string; partial?: boolean };
const defaultIcon = "rainbow";
const preview = (id: Icon) => new URL(
  `../../client/src-tauri/icons/variants/mipmap-xxxhdpi/ic_note_${id}.png`, import.meta.url,
).href;

// The settings pane can close while the OS is still confirming a change.
let switching: Promise<Selection> | undefined;
function requestIcon(id?: Icon) {
  if (switching) return switching;
  const result = window.__TAURI__.core.invoke<Selection>("app_icon", { id: id ?? null });
  if (!id) return result;
  switching = result.finally(() => { switching = undefined; });
  return switching;
}

export default function AppIconSettings() {
  const [selected, setSelected] = useState<Selection>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  async function select(id?: Icon) {
    setBusy(true);
    setError("");
    try {
      setSelected(await requestIcon(id));
    } catch {
      setError(id ? "图标切换失败，请重试。" : "无法读取当前图标。");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => { void select(); }, []);

  const hint = selected?.platform === "macos" ? "更改本机访达和程序坞中的图标。程序坞可能稍后刷新。"
    : selected?.platform === "windows" ? "更改窗口和本机快捷方式的图标。任务栏固定项可能稍后刷新。"
    : `仅更改本机的${selected?.platform === "ios" || selected?.platform === "android" ? "主屏幕" : "应用窗口"}图标，默认为小彩书。`;
  return (
    <section className="app-icon-settings" aria-label="应用图标" aria-busy={busy}>
      <div className="app-icon-title">
        <strong>应用图标</strong>
        <Button type="link" size="small" disabled={busy || !selected || selected.id === defaultIcon}
          onClick={() => select(defaultIcon)}>恢复默认</Button>
      </div>
      <p>{selected ? hint : busy && "正在读取图标…"}</p>
      <div className="app-icon-grid">
        {icons.map(([id, label]) => (
          <Button type="text" key={id} aria-pressed={selected?.id === id}
            disabled={busy || !selected} onClick={() => selected?.id !== id && select(id)}>
            <span className="app-icon-preview">
              <img src={preview(id)} alt="" draggable={false} />
              {selected?.id === id && <CheckCircleFilled aria-hidden />}
            </span>
            {label}
          </Button>
        ))}
      </div>
      {selected?.partial && !error && <div role="alert">
        {selected.platform === "macos" ? "选择已保存，无法更改应用文件的图标。请检查应用的写入权限。"
          : "选择已保存，部分快捷方式未能更新。"}
        <Button type="link" size="small" disabled={busy} onClick={() => select(selected.id)}>重试</Button>
      </div>}
      {error && <div role="alert">{error}{!selected && <Button type="link" onClick={() => select()}>重试</Button>}</div>}
    </section>
  );
}
