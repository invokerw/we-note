import { Alert, Button, Checkbox, Input, Space } from "antd";
import { useEffect, useRef, useState } from "react";

type Vault = { vault_id: string; name: string; write: boolean };
type Connection = {
  id: string;
  name: string;
  vaults: Vault[];
  can_create: boolean;
};
type Listing = { connections: Connection[]; vaults: Vault[] };
export type AccountMcpRequest = <T>(
  action: "mcpConnections" | "createMcpConnection" | "revokeMcpConnection",
  body?: Record<string, unknown>,
) => Promise<T>;

export function AccountConnections({
  request,
  origin,
}: {
  request: AccountMcpRequest;
  origin: string;
}) {
  const [listing, setListing] = useState<Listing>();
  const [adding, setAdding] = useState(false),
    [name, setName] = useState("Codex");
  const [scopes, setScopes] = useState<Record<string, boolean>>({}),
    [create, setCreate] = useState(false);
  const [issued, setIssued] = useState<{ id: string; config: string }>(),
    [busy, setBusy] = useState(false);
  const [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [revision, reload] = useState(0);
  const lock = useRef(false);
  useEffect(() => {
    let live = true;
    request<Listing>("mcpConnections")
      .then((value) => {
        if (live) setListing(value);
      })
      .catch((e) => {
        if (live) setError(String(e));
      });
    return () => {
      live = false;
    };
  }, [request, revision]);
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
  async function authorize() {
    const vaults = Object.entries(scopes).map(([vault_id, write]) => ({
      vault_id,
      write,
    }));
    const { connection, token } = await request<{
      connection: Connection;
      token: string;
    }>("createMcpConnection", {
      name: name.trim(),
      vaults,
      can_create: create,
    });
    const endpoint = new URL("/mcp", origin).href;
    const config = `[mcp_servers.wenote]\nurl = ${JSON.stringify(endpoint)}\nhttp_headers = { Authorization = ${JSON.stringify(`Bearer ${token}`)} }`;
    setIssued({ id: connection.id, config });
    setAdding(false);
    setScopes({});
    setCreate(false);
    reload((n) => n + 1);
  }
  return (
    <section aria-label="跨库 MCP 连接">
      <h3>跨库连接</h3>
      <p>连接直接访问已同步到服务器的笔记。关闭桌面窗口后仍可使用。</p>
      {listing?.connections.map((g) => (
        <fieldset key={g.id}>
          <legend>{g.name}</legend>
          <p>
            {g.vaults
              .map((v) => `${v.name}（${v.write ? "可编辑" : "只读"}）`)
              .join("、")}
            {g.can_create ? " · 允许建库" : ""}
          </p>
          <Button
            danger
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await request("revokeMcpConnection", { id: g.id });
                if (issued?.id === g.id) setIssued(undefined);
                reload((n) => n + 1);
                setNotice("跨库连接已撤销");
              })
            }
          >
            撤销跨库连接
          </Button>
        </fieldset>
      ))}
      {issued && (
        <div>
          <label>
            Codex 配置（含令牌，仅本次显示）
            <Input.TextArea
              value={issued.config}
              readOnly
              autoSize
              onFocus={(e) => e.target.select()}
            />
          </label>
          <Button
            onClick={() =>
              void run(async () => {
                await navigator.clipboard.writeText(issued.config);
                setNotice("已复制 Codex 配置");
              })
            }
          >
            复制 Codex 配置
          </Button>
        </div>
      )}
      {adding && listing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(authorize);
          }}
        >
          <Space direction="vertical">
            <label>
              跨库连接名称
              <Input
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            {listing.vaults.map((v) => (
              <Space key={v.vault_id} wrap>
                <Checkbox
                  checked={Object.hasOwn(scopes, v.vault_id)}
                  aria-label={`授权 ${v.name}`}
                  onChange={(e) =>
                    setScopes((prev) => {
                      const next = { ...prev };
                      if (e.target.checked) next[v.vault_id] = false;
                      else delete next[v.vault_id];
                      return next;
                    })
                  }
                >
                  {v.name}
                </Checkbox>
                <Checkbox
                  checked={!!scopes[v.vault_id]}
                  disabled={!v.write || !Object.hasOwn(scopes, v.vault_id)}
                  aria-label={`允许编辑 ${v.name}`}
                  onChange={(e) =>
                    setScopes((prev) => ({
                      ...prev,
                      [v.vault_id]: e.target.checked,
                    }))
                  }
                >
                  可编辑与回收
                </Checkbox>
              </Space>
            ))}
            <Checkbox
              checked={create}
              onChange={(e) => setCreate(e.target.checked)}
            >
              允许创建笔记库
            </Checkbox>
            <Space>
              <Button
                type="primary"
                htmlType="submit"
                loading={busy}
                disabled={
                  !name.trim() || (!create && !Object.keys(scopes).length)
                }
              >
                生成连接配置
              </Button>
              <Button disabled={busy} onClick={() => setAdding(false)}>
                取消
              </Button>
            </Space>
          </Space>
        </form>
      ) : (
        <Button
          disabled={!listing || busy}
          onClick={() => {
            setAdding(true);
            setIssued(undefined);
            setScopes({});
            setCreate(false);
            setNotice("");
          }}
        >
          新建跨库连接
        </Button>
      )}
      {error && (
        <Alert
          type="error"
          title={error}
          action={
            <Button
              onClick={() => {
                setError("");
                reload((n) => n + 1);
              }}
            >
              重试
            </Button>
          }
        />
      )}{" "}
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}
