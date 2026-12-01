import { useEffect, useReducer, useState } from "react";
import { Button, Input, Switch } from "antd";
import { CloudSyncOutlined, LaptopOutlined, ReloadOutlined } from "@ant-design/icons";
import { askAction } from "./actionDialog";

export type SyncSettings = {
  read: () => {
    root: string;
    automatic: boolean;
    background?: boolean;
    busy: boolean;
    report: string;
    currentDevices: string[];
    retry?: boolean;
  };
  setRoot?: (root: string) => void;
  setAutomatic: (enabled: boolean) => void;
  setBackground?: (enabled: boolean) => Promise<void>;
  diagnostics?: () => Promise<string | undefined>;
  sync: () => Promise<boolean | undefined>;
};

type Device = { id: string; name: string };
export default function DeviceSyncSettings({ settings, name, allBooks, devices }: {
  settings: SyncSettings;
  name: string;
  allBooks: boolean;
  devices: (remove?: string) => Promise<{devices: Device[]}>;
}) {
  const [, refresh] = useReducer(n => n + 1, 0);
  const [list, setList] = useState<Device[]>();
  const [diagnostic, setDiagnostic] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const networkChanged = () => setOnline(navigator.onLine);
    window.addEventListener("online", networkChanged);
    window.addEventListener("offline", networkChanged);
    window.addEventListener("sync-settings-updated", refresh);
    if (navigator.onLine) void settings.sync().catch(e => setError(String(e)));
    return () => {
      window.removeEventListener("online", networkChanged);
      window.removeEventListener("offline", networkChanged);
      window.removeEventListener("sync-settings-updated", refresh);
    };
  }, [settings]);
  const state = settings.read();
  const busy = pending || state.busy;
  async function run(action: () => Promise<unknown>) {
    setPending(true);
    setError("");
    try { await action(); } catch (e) { setError(String(e)); }
    finally { setPending(false); }
  }
  async function showDevices() {
    setList((await devices()).devices);
    setDiagnostic(await settings.diagnostics?.() || "");
  }
  async function removeDevice(device: Device) {
    if (await askAction(`移除设备 ${device.name}？该设备的现有绑定将无法继续同步。`, "移除设备")) {
      setList((await devices(device.id)).devices);
    }
  }
  const syncLabel = state.retry ? "重试未完成的笔记库" : allBooks ? "同步所有笔记库" : "立即同步";
  return <div className="device-sync-settings">
    <section className="sync-overview" aria-label="同步状态">
      <div className="sync-scope">
        <CloudSyncOutlined aria-hidden="true" />
        <div><small>同步范围</small><strong>{allBooks ? "全部笔记库" : name}</strong></div>
      </div>
      <Button type="primary" icon={<ReloadOutlined aria-hidden="true" spin={state.busy}/>} disabled={busy || !online}
        onClick={() => void run(settings.sync)}>{syncLabel}</Button>
      <output aria-live="polite">{online ? state.report : `当前离线 · ${state.report}`}</output>
    </section>
    <section aria-label="同步选项">
      <div className="sync-option">
        <label htmlFor="sync-auto">前台自动同步<small>使用应用时，每 15 秒同步一次</small></label>
        <Switch id="sync-auto" aria-label="前台自动同步" checked={state.automatic}
          onChange={value => { settings.setAutomatic(value); refresh(); }} />
      </div>
      {settings.setBackground && <div className="sync-option">
        <label htmlFor="sync-background">Android 后台同步<small>切到后台后，由系统安排同步</small></label>
        <Switch id="sync-background" aria-label="Android 后台同步" checked={state.background} disabled={busy}
          onChange={value => void run(() => settings.setBackground!(value))} />
      </div>}
      {settings.setRoot ? <label className="sync-root">本地笔记目录<Input value={state.root} disabled={busy}
        onChange={e => { settings.setRoot?.(e.target.value); refresh(); }} /></label>
        : state.root && <p className="sync-root"><small>存储位置</small><span>{state.root}</span></p>}
    </section>
    <section aria-label="已注册设备">
      <div className="sync-device-heading"><strong>已注册设备</strong>
        <Button type="link" size="small" aria-label="查看已注册设备" disabled={pending || !online}
          onClick={() => void run(showDevices)}>{list ? "刷新" : "查看"}</Button>
      </div>
      {list && (list.length ? <ul>{list.map(device => <li key={device.id}>
        <details>
          <summary><LaptopOutlined aria-hidden="true"/> <span>{device.name}</span>
            {state.currentDevices.includes(device.id) && <small>当前设备</small>}
          </summary>
          <code>{device.id}</code>
        </details>
        {!state.currentDevices.includes(device.id) && <Button type="text" danger size="small" disabled={pending || !online}
          onClick={() => void run(() => removeDevice(device))}>移除</Button>}
      </li>)}</ul> : <p>暂无已注册设备</p>)}
      {state.background && diagnostic && diagnostic !== state.report && <output>{diagnostic}</output>}
      {error && <p role="alert">{error}</p>}
    </section>
  </div>;
}
