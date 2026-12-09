import { Alert, Button, Checkbox, Input, Space } from "antd";
import { useEffect, useRef, useState } from "react";
import { LocalMcpPanel, type useMcp } from "./Connections";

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
  return origin ? (
    <AccountConnections {...props} origin={origin} />
  ) : (
    <LocalMcpPanel connection={props.local} />
  );
}

function AccountConnections({
  request,
  origin,
  local,
}: SettingsProps & { origin: string }) {
  const [listing, setListing] = useState<Listing>();
  const [editing, setEditing] = useState<Connection>();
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
  const [unreachable, setUnreachable] = useState(false);
  useEffect(() => {
    let live = true;
    request<Listing>("mcpConnections")
      .then((value) => {
        if (live) {
          setListing(value);
          setUnreachable(false);
        }
      })
      .catch((e) => {
        if (live) {
          setError(String(e));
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
      setError("");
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
    if (issued?.id !== id) setIssued(undefined);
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
    }
    setAdding(false);
    setScopes({});
    setCreate(false);
    reload((n) => n + 1);
  }
  return (
    <section className="mcp-settings" aria-label="助手连接设置">
      {!unreachable && (
        <p>
          一个连接即可编辑已同步的笔记、创建笔记库和跨库移动。关闭桌面窗口后也可使用。
        </p>
      )}
      {!unreachable &&
        listing?.connections.map((g) => (
          <fieldset key={g.id}>
            <legend>{g.name}</legend>
            <p>
              {g.vaults
                .map((v) => `${v.name}（${v.write ? "可编辑" : "只读"}）`)
                .join("、")}
              {g.can_create ? " · 允许建库" : ""}
            </p>
            <Space wrap>
              <Button
                disabled={busy}
                onClick={() => void run(() => openForm(g.id))}
              >
                编辑权限
              </Button>
              <Button
                danger
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await request("revokeMcpConnection", { id: g.id });
                    if (issued?.id === g.id) setIssued(undefined);
                    reload((n) => n + 1);
                    if (editing?.id === g.id) setAdding(false);
                    setNotice("连接已撤销");
                  })
                }
              >
                撤销连接
              </Button>
            </Space>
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
      {!unreachable &&
        (adding && listing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(authorize);
            }}
          >
            <Space direction="vertical">
              <label>
                连接名称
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
                  {editing ? "保存权限" : "生成连接配置"}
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
            onClick={() => void run(() => openForm())}
          >
            新建连接
          </Button>
        ))}
      {error && (
        <Alert
          type="error"
          title={unreachable ? "暂时无法连接 WeNote 服务器" : error}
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
      {unreachable && local.available ? (
        <LocalMcpPanel connection={local} />
      ) : (
        local.grants.length > 0 && (
          <details key={local.scope}>
            <summary>本库已有的本机授权</summary>
            <LocalMcpPanel connection={local} existingOnly />
          </details>
        )
      )}
    </section>
  );
}
