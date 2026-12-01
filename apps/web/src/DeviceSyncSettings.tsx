import { useEffect, useReducer, useState } from "react";
import { Button, Checkbox, Input } from "antd";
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
export default function DeviceSyncSettings({ settings, name, allBooks, devices, refreshLibrary }: {
  settings: SyncSettings;
  name: string;
  allBooks: boolean;
  devices: (remove?: string) => Promise<{devices: Device[]}>;
  refreshLibrary: () => Promise<void>;
}) {
  const [, refresh] = useReducer(n => n + 1, 0);
  const [list, setList] = useState<Device[]>();
  const [diagnostic, setDiagnostic] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    window.addEventListener("sync-settings-updated", refresh);
    return () => window.removeEventListener("sync-settings-updated", refresh);
  }, []);
  const state = settings.read();
  const busy = pending || state.busy;
  async function run(action: () => Promise<void>) {
    setPending(true);
    setError("");
    try { await action(); } catch (e) { setError(String(e)); }
    finally { setPending(false); }
  }
  const syncLabel = state.retry ? "重试未完成的笔记库" : allBooks ? "同步所有笔记库" : "立即同步";
  return <div className="device-sync-settings">
    <p>当前笔记库 <strong>{name}</strong></p>
    {settings.setRoot ? <label>本地笔记目录<Input value={state.root} disabled={busy} onChange={e => { settings.setRoot?.(e.target.value); refresh(); }} /></label>
      : state.root && <p>存储位置 <span>{state.root}</span></p>}
    <Checkbox checked={state.automatic} disabled={busy} onChange={e => { settings.setAutomatic(e.target.checked); refresh(); }}>应用打开时每 15 秒同步</Checkbox>
    {settings.setBackground && <Checkbox checked={state.background} disabled={busy} onChange={e => void run(() => settings.setBackground!(e.target.checked))}>Android 后台同步</Checkbox>}
    <Button type="primary" disabled={busy} onClick={() => void run(async () => {
      if (await settings.sync()) await refreshLibrary();
    })}>{syncLabel}</Button>
    <output aria-live="polite">{state.report}</output>
    <Button disabled={busy} onClick={() => void run(async () => {
      setList((await devices()).devices);
      setDiagnostic(await settings.diagnostics?.() || "");
    })}>查看已注册设备</Button>
    {list && (list.length ? <ul>{list.map(d => <li key={d.id}>
      {d.name} · {d.id} {state.currentDevices.includes(d.id) ? "· 当前设备" : <Button size="small" disabled={busy} onClick={() => void run(async () => {
        if (await askAction(`移除设备 ${d.name}？该设备的现有绑定将无法继续同步。`, "移除设备")) setList((await devices(d.id)).devices);
      })}>移除</Button>}
    </li>)}</ul> : <p>暂无已注册设备</p>)}
    {state.background && diagnostic && diagnostic !== state.report && <output>{diagnostic}</output>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
