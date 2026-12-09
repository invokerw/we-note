import { Button } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import { useEffect, useState } from "react";
import type { Vault } from "./api";
import { askAction } from "./actionDialog";

export type VaultActions = {
  list: () => Promise<Vault[]>;
  create: (name: string) => Promise<Vault>;
  remove: (id: string, remaining: Vault[]) => Promise<void>;
};

export function NewVaultShortcut({onClick, disabled}: {onClick: () => void; disabled?: boolean}) {
  return <Button icon={<PlusOutlined/>} title="新建笔记库" aria-label="新建笔记库" aria-haspopup="dialog"
    disabled={disabled} onClick={onClick}>新建库</Button>;
}

export function VaultManager({current, list, create, remove}: {
  current: string;
  list: VaultActions["list"];
  create: () => void;
  remove: VaultActions["remove"];
}) {
  const [vaults, setVaults] = useState<Vault[]>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, reload] = useState(0);
  useEffect(() => {
    let active = true;
    setError("");
    list().then(items => {if (active) setVaults(items);})
      .catch(e => {if (active) setError(String(e));});
    return () => {active = false;};
  }, [list, revision]);
  async function deleteVault(vault: Vault) {
    if (busy || !vaults) return;
    setBusy(true);
    try {
      if (!await askAction(`永久删除「${vault.name}」？库内笔记、附件和分享链接将从服务器删除，无法撤销。已同步到设备的本地文件会保留。`, "永久删除")) return;
      setError("");
      const remaining = vaults.filter(item => item.id !== vault.id);
      await remove(vault.id, remaining);
      setVaults(remaining);
    } catch (e) { setError(String(e)); }
    finally { setBusy(false); }
  }
  return <div className="vault-manager">
    <Button aria-label="新建笔记库" icon={<PlusOutlined />} onClick={create} disabled={busy}>新建笔记库</Button>
    {vaults ? <ul>{vaults.map(vault => <li key={vault.id}>
      <span>{vault.name}{vault.id === current && <small>当前库</small>}</span>
      {vault.can_delete && <Button type="text" danger aria-label={`删除 ${vault.name}`} disabled={busy}
        onClick={() => void deleteVault(vault)}>删除</Button>}
    </li>)}</ul> : !error && <p role="status">正在读取笔记库…</p>}
    {vaults?.length === 0 && <p>还没有笔记库</p>}
    {error && <p role="alert">{error} {!vaults && <Button onClick={() => reload(n => n + 1)}>重试</Button>}</p>}
  </div>;
}
