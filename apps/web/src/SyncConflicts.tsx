import { Alert, Button, Empty, Flex, Input, Modal } from "antd";
import { useEffect, useMemo, useState } from "react";
import { changedRange } from "./markdown/textFile";

type Preview = {
  target: string;
  local: string | null;
  remote: string | null;
  local_hash: string;
  remote_hash: string;
};
export function SyncConflicts({
  invoke,
  close,
  changed,
}: {
  invoke: <T>(action: string, args?: Record<string, unknown>) => Promise<T>;
  close: () => void;
  changed: () => Promise<void>;
}) {
  const [visible, setVisible] = useState(true);
  const [items, setItems] = useState<Record<string, string>>();
  const [copy, select] = useState("");
  const [preview, setPreview] = useState<Preview>();
  const [side, setSide] = useState("local");
  const [text, edit] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    invoke<Record<string, string>>("conflicts")
      .then((rows) => {
        if (live) setItems(rows);
      })
      .catch((e) => {
        if (live) setError(String(e));
      });
    return () => {
      live = false;
    };
  }, [invoke]);
  async function open(key: string) {
    setBusy(true);
    setError("");
    try {
      const data = await invoke<Preview>("conflict_preview", { copy: key });
      setPreview(data);
      select(key);
      edit(data.remote ?? data.local ?? "");
      setSide("local");
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function resolve(choice: "remote" | "local" | "merged") {
    if (!preview || busy) return;
    setBusy(true);
    setError("");
    try {
      await invoke("resolve_conflict", {
        copy,
        choice,
        remote_hash: preview.remote_hash,
        local_hash: preview.local_hash,
        text,
      });
      setItems((rows) =>
        Object.fromEntries(
          Object.entries(rows ?? {}).filter(([key]) => key !== copy),
        ),
      );
      setPreview(undefined);
      select("");
      await changed();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  const difference = useMemo(
    () =>
      preview?.local != null && preview.remote != null
        ? changedRange(preview.local, preview.remote)
        : null,
    [preview],
  );
  function compare(side: "local" | "remote") {
    const value = preview?.[side];
    if (value == null)
      return side === "remote" && !preview?.remote_hash
        ? "已删除"
        : "二进制文件";
    if (!difference) return value;
    const end = side === "local" ? difference.oldEnd : difference.newEnd;
    return (
      <>
        {value.slice(0, difference.start)}
        <mark>{value.slice(difference.start, end)}</mark>
        {value.slice(end)}
      </>
    );
  }
  const canMerge = preview?.local != null && (!preview.remote_hash || preview.remote !== null);
  function dismiss() {
    if (!busy) setVisible(false);
  }
  return (
    <Modal
      open={visible}
      centered
      className="sync-conflicts-dialog"
      title="同步冲突"
      width={preview ? 760 : 440}
      closable={{ disabled: busy, "aria-label": "关闭同步冲突" }}
      mask={{ closable: false }}
      onCancel={dismiss}
      afterClose={close}
      footer={
        <Flex wrap gap="small" justify="end">
          <Button type={preview ? "default" : "primary"} disabled={busy} onClick={dismiss}>
            关闭
          </Button>
          {preview && (
            <>
              <Button disabled={busy} onClick={() => resolve("local")}>采用本地副本</Button>
              <Button disabled={busy} onClick={() => resolve("remote")}>保留原笔记</Button>
              {canMerge && (
                <Button type="primary" disabled={busy} onClick={() => resolve("merged")}>
                  保存合并结果
                </Button>
              )}
            </>
          )}
        </Flex>
      }
    >
      {preview ? (
        <div className="conflict-preview">
          <h3>{preview.target}</h3>
          <div className="conflict-switch" role="group" aria-label="对比版本">
            <Button
              type={side === "local" ? "primary" : "default"}
              aria-pressed={side === "local"}
              onClick={() => setSide("local")}
            >
              本地副本
            </Button>
            <Button
              type={side === "remote" ? "primary" : "default"}
              aria-pressed={side === "remote"}
              onClick={() => setSide("remote")}
            >
              原笔记
            </Button>
          </div>
          <div className="recovery-columns" data-side={side}>
            <section data-side="local">
              <h4>本地副本</h4>
              <pre>{compare("local")}</pre>
            </section>
            <section data-side="remote">
              <h4>原笔记</h4>
              <pre>{compare("remote")}</pre>
            </section>
          </div>
          {canMerge && (
            <label>
              合并正文
              <Input.TextArea rows={4} value={text} onChange={(e) => edit(e.target.value)} />
            </label>
          )}
        </div>
      ) : items ? (
        Object.keys(items).length ? (
          <ul className="conflict-list">
            {Object.entries(items).map(([key, target]) => (
              <li key={key}>
                <Button type="text" block disabled={busy} onClick={() => open(key)}>
                  {target} · {key}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有待处理冲突。" />
        )
      ) : (
        !error && <p role="status">正在读取冲突…</p>
      )}
      {error && (
        <Alert
          type="error"
          showIcon
          role="alert"
          title={error}
          action={copy && <Button size="small" disabled={busy} onClick={() => open(copy)}>重新读取</Button>}
        />
      )}
    </Modal>
  );
}
