import { CheckCircleOutlined, DownOutlined, RightOutlined } from "@ant-design/icons";
import { Alert, Button, Checkbox, Input } from "antd";
import { ConnectionRow, VaultPermission } from "./ConnectionRow";
import { askAction } from "../actionDialog";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { digest, Library } from "./library";
import { draftLock, journal } from "./journal";
import { dispatch, type Grant } from "./protocol";
import { tools, readOnly, type Call } from "./tools";
import type { Backend } from "./backend";
import { changeMap, nodes } from "./content";

type Packet = { generation: string; sequence: number; message: unknown };
type Api = { request(message: unknown, token: string): Promise<unknown> };
export async function webMcpRequest(message: unknown, token: string) {
  const response = await fetch("/mcp", {
    method: "POST",
    credentials: "omit",
    redirect: "error",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(message),
  });
  if (!response.ok) {
    const details = await response.json().catch(() => ({}));
    throw Error(details.error?.message ?? `HTTP ${response.status}`);
  }
  return response.status === 202 ? null : response.json();
}
type BrowserTool = {
  name: string;
  description: string;
  inputSchema: unknown;
  execute: (args: unknown) => Promise<unknown>;
};
type BrowserRegistry = {
  registerTool: (tool: BrowserTool, options?: { signal: AbortSignal }) => void;
  unregisterTool?: (name: string) => void;
};
const core = () =>
  window.__TAURI__?.core as
    | (Window["__TAURI__"]["core"] & {
        Channel: new () => { onmessage: (p: Packet) => void };
      })
    | undefined;
declare global {
  interface Window {
    weNoteMCP?: Api;
  }
}
type Props = {
  scope: string;
  vault: string;
  desktop: boolean;
  backend: Backend;
  dirty: (path: string) => boolean;
  dirtyPath: string;
  webVault?: string;
  accountRequest?: Api["request"];
  changed: (path: string, previous?: string, deleted?: boolean) => void;
};
function stored(key: string): Grant[] {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value : value?.id ? [value] : [];
  } catch {
    return [];
  }
}
function useDirtyLock(scope: string | undefined, path: string) {
  useLayoutEffect(() => {
    if (!path || !scope || !navigator.locks) return;
    const controller = new AbortController();
    let release!: () => void;
    const wait = new Promise<void>((r) => (release = r));
    void navigator.locks
      .request(
        draftLock(scope, path),
        { mode: "shared", signal: controller.signal },
        () => wait,
      )
      .catch(() => {});
    return () => {
      release();
      controller.abort();
    };
  }, [scope, path]);
}
export function useMcp(props: Props) {
  const current = useRef(props);
  current.current = props;
  const key = "wenote-mcp-grant:" + props.scope;
  const [revision, reload] = useState(0),
    [urls, address] = useState<Record<string, string>>({}),
    [error, status] = useState("");
  const hosts = useRef(
    new Map<
      string,
      {
        library: Library;
        api: Api;
        request: (m: unknown) => ReturnType<typeof dispatch>;
        stop: () => void;
      }
    >(),
  );
  const grants = useMemo(() => props.scope ? stored(key) : [], [props.scope, key, revision]);
  useEffect(() => {
    const change = (e: StorageEvent) => {
      if (e.key === key) reload((n) => n + 1);
    };
    window.addEventListener("storage", change);
    return () => window.removeEventListener("storage", change);
  }, [key]);
  // Keep the account-scoped lock for tabs running earlier releases.
  useDirtyLock(props.scope, props.dirtyPath);
  useDirtyLock(props.webVault, props.dirtyPath);
  useEffect(
    () => () => {
      for (const host of hosts.current.values()) host.stop();
      hosts.current.clear();
    },
    [key, props.desktop],
  );
  useEffect(() => {
    status("");
    for (const [id, host] of hosts.current)
      if (!grants.some((g) => g.id === id)) {
        host.stop();
        hosts.current.delete(id);
      }
    if (!props.accountRequest && (!props.scope || !grants.length)) return;
    function start(auth: Grant) {
      let live = true;
      const generation = crypto.randomUUID();
      const scope = props.scope;
      const active = () =>
        live &&
        current.current.scope === scope &&
        stored(key).some((g) => g.id === auth.id);
      const library = new Library(
        {
          scope,
          vault: props.vault,
          backend: props.backend,
          active,
          async dirty(path) {
            if (current.current.dirty(path)) return true;
            const accountLock = draftLock(scope, path);
            const vaultLock = props.webVault && draftLock(props.webVault, path);
            const { held = [], pending = [] } = await navigator.locks.query();
            return [...held, ...pending].some(lock => lock.name === accountLock || lock.name === vaultLock);
          },
          changed(path, previous, deleted) {
            if (active()) current.current.changed(path, previous, deleted);
          },
        },
        journal(scope),
      );
      const request = (m: unknown) =>
        dispatch(m, auth, active, (c) => library.run(c, auth.id, auth.write));
      const api: Api = {
        async request(m, token) {
          if (typeof token !== "string" || (await digest(token)) !== auth.hash)
            throw Error("ACCESS_DENIED");
          return request(m);
        },
      };
      const registry = (
        navigator as Navigator & { modelContext?: BrowserRegistry }
      ).modelContext;
      const names: string[] = [];
      const controller = new AbortController();
      if (auth.browserTools && registry?.registerTool) {
        try {
          for (const t of tools.filter((t) => auth.write || readOnly(t.name))) {
            const name = "wenote_" + t.name;
            registry.registerTool(
              {
                name,
                description: t.description,
                inputSchema: t.inputSchema,
                execute: async (args) => {
                  const reply = await request({
                    jsonrpc: "2.0",
                    id: 1,
                    method: "tools/call",
                    params: { name: t.name, arguments: args },
                  });
                  return reply && "result" in reply ? reply.result : reply;
                },
              },
              { signal: controller.signal },
            );
            names.push(name);
          }
        } catch (e) {
          status(String(e));
        }
      }
      const native = props.desktop && !auth.internal ? core() : undefined;
      if (native) {
        const channel = new native.Channel();
        channel.onmessage = async (p) => {
          if (p.generation === generation) {
            const result = await request(p.message);
            await native.invoke("mcp_reply", {
              generation,
              sequence: p.sequence,
              result,
            });
          }
        };
        const open = (port: number) =>
          native.invoke<string>("mcp_open", {
            generation,
            port,
            tokenHash: auth.hash,
            channel,
          });
        void open(Number(localStorage.getItem(key + auth.id + ":port")) || 0)
          .then((endpoint) => {
            if (!active()) {
              void native.invoke("mcp_close", { generation });
              return;
            }
            address((all) => ({ ...all, [auth.id]: endpoint }));
            localStorage.setItem(
              key + auth.id + ":port",
              new URL(endpoint).port,
            );
          })
          .catch((e) => {
            if (active()) status(String(e));
          });
      }
      const flush = () => {
        if (active() && auth.write)
          void library.journal
            .lock(async () => {
              if (active()) await library.flush(await library.journal.load());
            })
            .catch((e) => {
              if (active()) status(String(e));
            });
      };
      flush();
      window.addEventListener("online", flush);
      window.addEventListener("focus", flush);
      const stop = () => {
        live = false;
        window.removeEventListener("online", flush);
        window.removeEventListener("focus", flush);
        controller.abort();
        for (const name of names) {
          try {
            registry?.unregisterTool?.(name);
          } catch {
            /* Already unregistered by signal. */
          }
        }
        if (native) void native.invoke("mcp_close", { generation });
      };
      return { library, api, request, stop };
    }
    for (const grant of grants)
      if (!hosts.current.has(grant.id))
        hosts.current.set(grant.id, start(grant));
    const gateway: Api = {
      async request(message, token) {
        if (typeof token !== "string") throw Error("ACCESS_DENIED");
        if (token.startsWith("mcp_")) {
          if (!props.accountRequest || current.current.accountRequest !== props.accountRequest) throw Error("ACCESS_DENIED");
          return props.accountRequest(message, token);
        }
        const hash = await digest(token);
        const match = grants.find((g) => !g.internal && g.hash === hash);
        const host = match && hosts.current.get(match.id);
        if (!host) throw Error("ACCESS_DENIED");
        return host.api.request(message, token);
      },
    };
    window.weNoteMCP = gateway;
    return () => {
      if (window.weNoteMCP === gateway) delete window.weNoteMCP;
    };
  }, [key, grants, props.scope, props.vault, props.desktop, props.accountRequest]);
  async function change(update: (grants: Grant[]) => Grant[]) {
    await navigator.locks.request(key, () => {
      if (!props.scope || current.current.scope !== props.scope)
        throw Error("笔记库已切换");
      localStorage.setItem(key, JSON.stringify(update(stored(key))));
      reload((n) => n + 1);
    });
  }
  async function enable(name: string, write: boolean, browserTools: boolean) {
    const token = crypto.randomUUID() + crypto.randomUUID();
    const grant = {
      id: crypto.randomUUID(),
      hash: await digest(token),
      name,
      write,
      browserTools,
    };
    await change((grants) => {
      if (browserTools && grants.some((g) => g.browserTools))
        throw Error("当前页面已为浏览器助手授权");
      return [...grants, grant];
    });
    return { id: grant.id, value: token };
  }
  async function revoke(id: string) {
    await change((grants) => grants.filter((g) => g.id !== id));
    localStorage.removeItem(key + id + ":port");
  }
  const assistantGrant = grants.find((g) => g.internal);
  async function authorizeAssistant(write: boolean) {
    await change((list) => [
      ...list.filter((g) => !g.internal),
      {
        id: crypto.randomUUID(),
        hash: "",
        internal: true,
        name: "笔记助手",
        write,
      },
    ]);
  }
  function assistantHost(id: string) {
    const host = hosts.current.get(id);
    if (
      !host ||
      current.current.scope !== props.scope ||
      !stored(key).some((g) => g.internal && g.id === id)
    )
      throw Error("笔记助手的库授权已失效");
    return host;
  }
  async function assistantMapPreview(
    id: string,
    call: Extract<Call, { name: "edit_mindmap" }>,
  ) {
    const { library } = assistantHost(id);
    return library.journal.lock(async () => {
      library.check();
      const state = await library.journal.load();
      const doc = state.docs.find(
        (d) => d.id === call.args.file_id && !d.deleted,
      );
      if (
        !doc ||
        doc.version !== call.args.base_version_id ||
        doc.path !== call.args.base_path
      )
        throw Error("导图已改变，请重新读取");
      const source = await library.body(doc);
      library.check();
      const result = changeMap(source, call.args.operations);
      return {
        nodes: nodes(source),
        removedNodes: result.removed_nodes,
        removedArrows: result.removed_arrows,
        removedSummaries: result.removed_summaries,
      };
    });
  }
  async function assistantReceipts(id: string) {
    const { library } = assistantHost(id);
    const state = await library.journal.load();
    library.check();
    return (operation: string) =>
      state.receipts[JSON.stringify([id, operation])];
  }
  async function assistantRpc(
    id: string,
    method: "tools/list" | "tools/call",
    call?: Call,
  ) {
    const host = assistantHost(id);
    const reply = await host.request({
      jsonrpc: "2.0",
      id: 1,
      method,
      params: call && { name: call.name, arguments: call.args },
    });
    if (!reply || "error" in reply)
      throw Error(reply?.error?.message ?? "连接已关闭");
    const result = reply.result as {
      tools?: typeof tools;
      isError?: boolean;
      structuredContent?: Record<string, unknown>;
    };
    if (result.isError)
      throw Error(
        `${result.structuredContent?.code}：${result.structuredContent?.message}`,
      );
    return result;
  }
  const library = () =>
    hosts.current.get((grants.find((g) => g.write) ?? grants[0])?.id)?.library;
  return {
    grants,
    enable,
    revoke,
    urls,
    error,
    library,
    available: !!props.scope,
    scope: props.scope,
    assistantGrant,
    authorizeAssistant,
    assistantRpc,
    assistantMapPreview,
    assistantReceipts,
  };
}
export function LocalMcpPanel({
  connection,
  existingOnly = false,
}: {
  connection: ReturnType<typeof useMcp>;
  existingOnly?: boolean;
}) {
  const [adding, setAdding] = useState(false),
    [name, setName] = useState("本机助手"),
    [write, setWrite] = useState(false),
    [browserTools, setBrowserTools] = useState(false);
  const [secret, setSecret] = useState({ id: "", value: "" }),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [conflicts, setConflicts] = useState<
    Awaited<ReturnType<Library["conflicts"]>>
  >([]);
  const [showConflicts, setShowConflicts] = useState(false);
  const [busy, setBusy] = useState(false);
  const writable = connection.grants.some(g => g.write);
  const library = connection.library();
  async function handle(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!writable) return;
    let active = true;
    connection.library()?.conflicts().then(items => {
      if (active) {
        setConflicts(items);
        setShowConflicts(items.length > 0);
      }
    }).catch(cause => { if (active) setError(String(cause)); });
    return () => { active = false; };
  }, [connection.grants]);
  if (!connection.available) return <p>请先打开笔记库。</p>;
  return (
    <section aria-label="本机授权" className="mcp-local">
      <div className="mcp-section-heading">
        <h4>本机授权</h4>
        {writable && (
          <Button type="text" size="small" disabled={busy} aria-expanded={showConflicts}
            onClick={() => {
              if (showConflicts) setShowConflicts(false);
              else void handle(async () => {
                setConflicts((await connection.library()?.conflicts()) ?? []);
                setShowConflicts(true);
              });
            }}>
            {showConflicts ? "收起同步冲突" : "查看同步冲突"}
            {showConflicts ? <DownOutlined aria-hidden /> : <RightOutlined aria-hidden />}
          </Button>
        )}
      </div>
      {!existingOnly && <p className="mcp-hint">本机连接可在此笔记库中离线使用。</p>}
      {connection.grants.length > 0 && (
        <ul className="mcp-list">
          {connection.grants.map((grant) => (
            <ConnectionRow
              key={grant.id}
              name={grant.name}
              assistant={grant.internal}
              disabled={busy}
              permissions={<>
                <VaultPermission name="当前笔记库" write={grant.write} />
                {grant.internal && <span className="mcp-note">仅此客户端</span>}
              </>}
              onRevoke={async () => {
                await connection.revoke(grant.id);
                if (secret.id === grant.id) setSecret({ id: "", value: "" });
              }}
              onCache={library && !library.context.backend.native
                ? () => void handle(async () => setNotice(await library.cacheVault()))
                : undefined}
            >
              {!grant.internal && <>
                {connection.urls[grant.id] ? (
                  <p>连接地址 <code>{connection.urls[grant.id]}</code>，请求头使用 <code>Authorization: Bearer</code> 加连接令牌。</p>
                ) : (
                  <p>当前应用使用 <code>window.weNoteMCP.request(message, token)</code>。</p>
                )}
                {secret.id === grant.id && (
                  <label>连接令牌（仅此次显示）
                    <Input readOnly value={secret.value} onFocus={e => e.target.select()} />
                  </label>
                )}
              </>}
            </ConnectionRow>
          ))}
        </ul>
      )}
      {writable && showConflicts && (
        <div className="mcp-conflicts">
          {!conflicts.length && <p role="status"><CheckCircleOutlined /> 当前笔记库暂无同步冲突</p>}
          {conflicts.map((item) => (
            <div key={item.id}>
              <p>{item.path} · {item.reason}</p>
              <details>
                <summary>查看待同步内容</summary>
                <pre>{item.text ?? "文件路径操作"}</pre>
              </details>
              <Button disabled={busy} onClick={() => void handle(async () => {
                if (await askAction(`放弃「${item.path}」待同步的 MCP 修改并使用已保存版本？`, "放弃修改")) {
                  await library?.acceptStored(item.id, item.version);
                  setConflicts((await library?.conflicts()) ?? []);
                }
              })}>使用已保存版本</Button>
            </div>
          ))}
        </div>
      )}
      {!existingOnly && (adding || !connection.grants.length ? (
        <form className="mcp-local-form" onSubmit={e => {
          e.preventDefault();
          if (!name.trim()) return;
          void handle(async () => {
            setSecret(await connection.enable(name.trim(), write, browserTools));
            setAdding(false);
            setWrite(false);
            setBrowserTools(false);
          });
        }}>
          <label>连接名称<Input required value={name} onChange={e => setName(e.target.value)} /></label>
          <Checkbox checked={write} onChange={e => setWrite(e.target.checked)}>允许新建、修改和移入回收站</Checkbox>
          {"modelContext" in navigator && !connection.grants.some(g => g.browserTools) && (
            <Checkbox checked={browserTools} onChange={e => setBrowserTools(e.target.checked)}>
              允许当前浏览器的 WebMCP 助手使用此授权
            </Checkbox>
          )}
          <div>
            <Button type="primary" htmlType="submit" loading={busy} disabled={!name.trim()}>授权当前笔记库</Button>
            {adding && <Button type="text" disabled={busy} onClick={() => setAdding(false)}>取消</Button>}
          </div>
        </form>
      ) : (
        <Button disabled={busy} onClick={() => setAdding(true)}>添加连接</Button>
      ))}
      {notice && <p role="status">{notice}</p>}
      {(error || connection.error) && <Alert type="error" title={error || connection.error} />}
    </section>
  );
}
