import { InfoCircleOutlined, LinkOutlined, PlusOutlined } from "@ant-design/icons";
import { Alert, Button, Checkbox, Form, Input } from "antd";
import { useEffect, useRef, useState } from "react";
import { LocalMcpPanel, type useMcp } from "./Connections";
import { ConnectionDialog, ConnectionRow, VaultPermission } from "./ConnectionRow";

type Vault = { vault_id: string; name: string; write: boolean };
type Connection = {
  id: string;
  name: string;
  vaults: Vault[];
  can_create: boolean;
};
type Listing = { connections: Connection[]; vaults: Vault[] };
export type AccountMcpRequest = <T>(
  action:
    | "mcpConnections"
    | "createMcpConnection"
    | "updateMcpConnection"
    | "revokeMcpConnection",
  body?: Record<string, unknown>,
) => Promise<T>;

type SettingsProps = {
  request: AccountMcpRequest;
  origin?: string;
  local: ReturnType<typeof useMcp>;
};

export function McpSettings({ origin, ...props }: SettingsProps) {
  return (
    <section className="mcp-settings" aria-label="助手连接设置">
      {origin ? <AccountConnections {...props} origin={origin} /> : <LocalMcpPanel connection={props.local} />}
    </section>
  );
}

function AccountConnections({
  request,
  origin,
  local,
}: SettingsProps & { origin: string }) {
  const [listing, setListing] = useState<Listing>();
  const [loadError, setLoadError] = useState("");
  const [showHelp, setShowHelp] = useState(false);
  const [editing, setEditing] = useState<Connection>();
  const [adding, setAdding] = useState(false),
    [name, setName] = useState("Codex");
  const [scopes, setScopes] = useState<Record<string, boolean>>({}),
    [create, setCreate] = useState(false);
  const [issued, setIssued] = useState(""),
    [busy, setBusy] = useState(false);
  const [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [revision, reload] = useState(0);
  const lock = useRef(false);
  const [unreachable, setUnreachable] = useState(false);
  useEffect(() => {
    let live = true;
    request<Listing>("mcpConnections")
      .then((value) => {
        if (live) {
          setListing(value);
          setLoadError("");
          setUnreachable(false);
        }
      })
      .catch((e) => {
        if (live) {
          setLoadError(String(e));
          setUnreachable(
            !navigator.onLine ||
              e instanceof TypeError ||
              /error sending request|networkerror|failed to fetch|load failed/i.test(
                String(e),
              ),
          );
        }
      });
    return () => {
      live = false;
    };
  }, [request, revision]);
  useEffect(() => {
    if (!unreachable) return;
    const retry = () => {
      setLoadError("");
      reload((n) => n + 1);
    };
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [unreachable]);
  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (e) {
      setError(String(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function openForm(id?: string) {
    // Include vaults created by the assistant since settings were opened.
    const fresh = await request<Listing>("mcpConnections");
    setListing(fresh);
    setLoadError("");
    const original = id
      ? fresh.connections.find((g) => g.id === id)
      : undefined;
    if (id && !original) throw Error("连接已撤销");
    setEditing(original);
    setName(original?.name ?? "Codex");
    setScopes(
      Object.fromEntries(
        (original?.vaults ?? []).map((v) => [v.vault_id, v.write]),
      ),
    );
    setCreate(original?.can_create ?? false);
    setAdding(true);
  }
  async function authorize() {
    const vaults = Object.entries(scopes).map(([vault_id, write]) => ({
      vault_id,
      write,
    }));
    if (editing) {
      const previous = new Map(
        editing.vaults.map((v) => [v.vault_id, v.write]),
      );
      await request("updateMcpConnection", {
        id: editing.id,
        ...(name.trim() !== editing.name && { name: name.trim() }),
        ...(create !== editing.can_create && { can_create: create }),
        vaults: vaults.filter((v) => previous.get(v.vault_id) !== v.write),
        remove_vaults: editing.vaults
          .map((v) => v.vault_id)
          .filter((id) => !Object.hasOwn(scopes, id)),
      });
      setNotice("连接权限已更新");
    } else {
      const { token } = await request<{ token: string }>("createMcpConnection", {
        name: name.trim(),
        vaults,
        can_create: create,
      });
      const endpoint = new URL("/mcp", origin).href;
      const config = `[mcp_servers.wenote]\nurl = ${JSON.stringify(endpoint)}\nhttp_headers = { Authorization = ${JSON.stringify(`Bearer ${token}`)} }`;
      setIssued(config);
    }
    setAdding(false);
    setScopes({});
    setCreate(false);
    reload((n) => n + 1);
  }
  function dismiss() {
    setAdding(false);
    setIssued("");
    setError("");
    setNotice("");
  }
  const invalid = !name.trim() || (!create && !Object.keys(scopes).length);
  const submit = () => { if (!invalid) void run(authorize); };
  return (
    <>
      {!unreachable && (
        <>
          <div className="mcp-toolbar">
            <Button type="primary" icon={<PlusOutlined aria-hidden />} disabled={!listing || busy}
              onClick={() => void run(() => openForm())}>
              新建连接
            </Button>
          </div>
          <section aria-label="账号连接">
            <div className="mcp-section-heading">
              <h4>账号连接</h4>
              <Button type="text" size="small" icon={<InfoCircleOutlined />} aria-label="账号连接说明"
                aria-expanded={showHelp} onClick={() => setShowHelp(!showHelp)} />
            </div>
            {showHelp && (
              <p className="mcp-hint">助手可以按授权访问已同步的笔记、创建笔记库或跨库移动笔记。关闭桌面窗口后，连接仍可使用。</p>
            )}
            {!listing && !loadError && <p role="status">正在读取连接…</p>}
            {listing?.connections.length === 0 && (
              <div className="mcp-empty"><LinkOutlined />尚未创建账号连接</div>
            )}
            {!!listing?.connections.length && (
              <ul className="mcp-list">
                {listing.connections.map((g) => (
                  <ConnectionRow
                    key={g.id}
                    name={g.name}
                    disabled={busy}
                    permissions={<>
                      {g.vaults.map((v) => <VaultPermission key={v.vault_id} name={v.name} write={v.write} />)}
                      {g.can_create && <span className="mcp-note">允许建库</span>}
                      {!g.can_create && !g.vaults.length && <span>未授权笔记库</span>}
                    </>}
                    onEdit={() => void run(() => openForm(g.id))}
                    onRevoke={async () => {
                      await request("revokeMcpConnection", { id: g.id });
                      setListing(current => current && ({ ...current, connections: current.connections.filter(item => item.id !== g.id) }));
                      setNotice("连接已撤销");
                      reload(n => n + 1);
                    }}
                  />
                ))}
              </ul>
            )}
          </section>
        </>
      )}
      {adding && listing && (
        <ConnectionDialog
          title={editing ? "编辑权限" : "新建连接"}
          okText={editing ? "保存权限" : "生成连接配置"}
          onOk={submit}
          onCancel={dismiss}
          confirmLoading={busy}
          okButtonProps={{ disabled: invalid }}
        >
          <Form layout="vertical" disabled={busy} onFinish={submit}>
            <Form.Item label="连接名称" htmlFor="mcp-name">
              <Input id="mcp-name" autoFocus required maxLength={80} value={name} onChange={e => setName(e.target.value)} />
            </Form.Item>
            <fieldset className="mcp-permissions">
              <legend>笔记库权限</legend>
              {listing.vaults.map((v) => (
                <div className="mcp-vault" key={v.vault_id}>
                  <Checkbox
                    checked={Object.hasOwn(scopes, v.vault_id)}
                    aria-label={`授权 ${v.name}`}
                    onChange={(e) => {
                      const next = { ...scopes };
                      if (e.target.checked) next[v.vault_id] = false;
                      else delete next[v.vault_id];
                      setScopes(next);
                    }}
                  >
                    {v.name}
                  </Checkbox>
                  <Checkbox
                    checked={!!scopes[v.vault_id]}
                    disabled={busy || !v.write || !Object.hasOwn(scopes, v.vault_id)}
                    aria-label={`允许编辑 ${v.name}`}
                    onChange={e => setScopes({ ...scopes, [v.vault_id]: e.target.checked })}
                  >
                    可编辑与回收
                  </Checkbox>
                </div>
              ))}
            </fieldset>
            <Checkbox checked={create} onChange={e => setCreate(e.target.checked)}>允许创建笔记库</Checkbox>
            <p className="mcp-form-note">{editing ? "保存后，原连接配置继续有效。" : "勾选笔记库后默认为只读。"}</p>
            {error && <Alert type="error" title={error} />}
          </Form>
        </ConnectionDialog>
      )}
      {issued && (
        <ConnectionDialog
          title="Codex 配置（含令牌，仅本次显示）"
          mask={{ closable: false }}
          okText="复制 Codex 配置"
          cancelText="完成"
          confirmLoading={busy}
          onCancel={dismiss}
          onOk={() => void run(async () => {
            await navigator.clipboard.writeText(issued);
            setNotice("已复制 Codex 配置");
          })}
        >
          <Input.TextArea aria-label="Codex 配置" value={issued} readOnly autoSize onFocus={e => e.target.select()} />
          {error && <Alert type="error" title={error} />}
          {notice && <p role="status">{notice}</p>}
        </ConnectionDialog>
      )}
      {!adding && !issued && (loadError || error) && (
        <Alert
          type="error"
          title={unreachable ? "暂时无法连接 WeNote 服务器" : loadError || error}
          action={<Button onClick={() => { setError(""); setLoadError(""); reload(n => n + 1); }}>重试</Button>}
        />
      )}
      {!issued && notice && <p role="status">{notice}</p>}
      {local.available && (unreachable || local.grants.length > 0) && (
        <LocalMcpPanel key={local.scope} connection={local} existingOnly={!unreachable} />
      )}
    </>
  );
}
