import type { BatchItem, BatchOp, Versions } from "./batchEntries";
import { useCallback, useEffect, useRef, useState } from "react";
import { LockOutlined } from "@ant-design/icons";
import { Button, Input, Modal, Radio, type InputRef } from "antd";
import { containsEntry, entryName, isFolder } from "./libraryEntries";
import { askAction } from "./actionDialog";
import { readingGrants } from "./readingSession";
import { newReadingPasswordError } from "./readingPasswordValidation";
import "./readingPassword.css";

export type Rule = {
  id: number;
  path: string;
  open: boolean;
  file_id?: string;
};
export type ReadingState = {
  owner: boolean;
  configured: boolean;
  verified: boolean;
  email: string;
  version: number;
  rules: Rule[];
  trash_rules?: Rule[];
};
export type ReadingInput = {
  action: string;
  path?: string;
  password?: string;
  new_password?: string;
  rule_id?: number;
  shares?: string;
};
export type ReadingTransport = {
  state: () => Promise<ReadingState>;
  change: (body: ReadingInput) => Promise<{ grant?: string; shares?: number }>;
  mail: () => Promise<void>;
  unlocked?: (grant: string) => Promise<void>;
  verifyURL: string;
};
type Dialog = {
  ruleID?: number;
  kind: "protect" | "remove" | "mail" | "export" | "scope" | "shares";
  cancel?: () => void;
  path: string;
  shares?: number;
  next?: (grant: string) => Promise<void>;
};
const empty: ReadingState = {
  owner: false,
  configured: false,
  verified: false,
  email: "",
  version: 0,
  rules: [],
};
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
export function useReadingPassword(
  scope: string,
  io: ReadingTransport,
  update: () => Promise<void>,
  beforeProtect: (path: string) => Promise<boolean>,
  initialState?: ReadingState,
) {
  const prepared = useRef(initialState ? {scope, state: initialState} : undefined);
  const [snapshot, setState] = useState(prepared.current);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState("");
  const current = useRef(scope);
  current.current = scope;
  const transport = useRef(io);
  transport.current = io;
  const changed = useRef(update);
  changed.current = update;
  const previous = useRef(""),
    sequence = useRef(0);
  const state = snapshot?.scope === scope ? snapshot.state : empty;
  const refresh = useCallback(
    async (force = false) => {
      if (!scope) return;
      const seq = ++sequence.current;
      try {
        const next = await transport.current.state();
        if (scope !== current.current || seq !== sequence.current) return;
        for (const key of readingGrants.keys())
          if (
            ![...next.rules, ...(next.trash_rules || [])].some(
              (r) => r.path === key && r.open,
            )
          )
            readingGrants.delete(key);
        const fingerprint = JSON.stringify(next);
        const reload = force || previous.current !== fingerprint;
        previous.current = fingerprint;
        setState({ scope, state: next });
        setError("");
        if (reload) await changed.current();
      } catch (e) {
        if (scope !== current.current || seq !== sequence.current) return;
        setError(message(e));
        setState(undefined);
      }
    },
    [scope],
  );
  useEffect(() => {
    previous.current = "";
    readingGrants.clear();
    setDialog(null);
    setNotice("");
    setError("");
    if (!scope) return;
    if (prepared.current?.scope === scope) {
      previous.current = JSON.stringify(prepared.current.state);
      prepared.current = undefined;
    } else void refresh();
    const check = () => {
      if (document.visibilityState !== "hidden") void refresh();
    };
    const timer = window.setInterval(check, 5000);
    window.addEventListener("focus", check);
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      ++sequence.current;
      readingGrants.clear();
      clearInterval(timer);
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [scope, refresh]);
  const rules = state.rules.map((r) => ({
    ...r,
    open: r.open && readingGrants.has(r.path),
  }));
  function blocker(path: string) {
    return rules.find((r) => !r.open && containsEntry(r.path, path));
  }
  const navigation = useRef(0);
  function navigate(path: string) {
    ++navigation.current;
    let removed = false;
    for (const key of readingGrants.keys())
      if (!containsEntry(key, path)) {
        readingGrants.delete(key);
        removed = true;
      }
    if (removed) {
      setState((s) => s && { ...s });
      void refresh(true);
    }
  }
  async function unlock(path: string, password: string, ruleID?: number) {
    const before = navigation.current;
    const result = await io.change({
      action: "unlock",
      path,
      password,
      rule_id: ruleID,
    });
    if (scope !== current.current || before !== navigation.current)
      throw Error("已离开当前项目");
    if (!result.grant) throw Error("解锁授权无效，请重试");
    readingGrants.set(path, result.grant);
    try {
      await io.unlocked?.(result.grant);
    } finally {
      await refresh(true);
    }
  }
  async function submit(d: Dialog, password: string, shares: string) {
    if (d.kind === "scope" || d.kind === "shares") {
      if (d.kind === "scope") await unlock(d.path, password);
      setDialog(null);
      await d.next?.(shares);
      return;
    }
    if (d.kind === "mail") {
      await io.mail();
      setNotice("已发送，请查收邮件");
    } else if (d.kind === "export") {
      const res = await io.change({ action: "export", password });
      if (!res.grant) throw Error("导出授权无效，请重试");
      await d.next?.(res.grant);
    } else {
      if (d.kind === "protect" && !(await beforeProtect(d.path))) return;
      try {
        await io.change({
          action: d.kind,
          rule_id: d.ruleID,
          path: d.path,
          password: d.kind === "remove" ? password : undefined,
          new_password:
            d.kind === "protect" && !state.configured ? password : undefined,
          shares,
        });
      } catch (e) {
        await refresh();
        if ((e as { code: string }).code === "READING_SHARES") {
          const res = await io.change({ action: "inspect", path: d.path });
          setDialog({ ...d, shares: res.shares });
        }
        throw e;
      }
      for (const key of readingGrants.keys())
        if (containsEntry(d.path, key)) readingGrants.delete(key);
      await refresh(true);
    }
    setDialog(null);
  }
  function promptScope(
    kind: "scope" | "shares",
    path: string,
    shares?: number,
  ) {
    return new Promise<string>((resolve, reject) =>
      setDialog({
        kind,
        path,
        shares,
        cancel: () => reject(Error("操作已取消")),
        next: async (value) => resolve(value),
      }),
    );
  }
  async function authorizePath(path: string) {
    let gate = blocker(path);
    while (gate) {
      await promptScope("scope", gate.path);
      if (current.current !== scope) throw Error("已离开当前笔记库");
      const latest = await io.state();
      gate = latest.rules.find(rule => !rule.open && containsEntry(rule.path, path));
    }
  }
  async function moveOptions(
    source: string,
    destination: string,
    operation: BatchOp,
  ) {
    if (!state.configured) return {};
    let latest = await io.state();
    for (;;) {
      const gate = latest.rules.find(
        (r) =>
          !r.open &&
          (containsEntry(r.path, source) ||
            containsEntry(source, r.path) ||
            (!!destination && containsEntry(r.path, destination))),
      );
      if (!gate) break;
      await promptScope("scope", gate.path);
      latest = await io.state();
    }
    if (!destination) return {};
    const from = latest.rules.filter((r) => containsEntry(r.path, source));
    const to = latest.rules.some((r) => containsEntry(r.path, destination));
    if (operation === "copy" && !to && from.length && !from.some((r) => r.path === source)) {
      if (
        !(await askAction(
          "目标位置的这份内容将可以直接阅读。",
          "继续",
          false,
          "返回",
        ))
      )
        throw Error("操作已取消");
      return { confirm_exposure: true };
    }
    if (operation === "move" && to && !from.length) {
      const result = await io.change({ action: "inspect", path: source });
      if (result.shares)
        return { shares: await promptScope("shares", source, result.shares) };
    }
    return {};
  }
  async function prepareBatch(
    operation: BatchOp, item: BatchItem, reverse: boolean, revisions: () => Promise<Versions>,
  ): Promise<BatchItem | undefined> {
    const relevant = rules.filter(r => containsEntry(item.source, r.path) || containsEntry(r.path, item.source) ||
      (!!item.destination && containsEntry(r.path, item.destination)));
    if (!relevant.length && !item.serverVersions) return;
    const options = await moveOptions(item.source, item.destination, operation);
    const expected = { ...item.expected };
    const hidden = relevant.filter(r => !r.open);
    if (hidden.length && !reverse && !item.serverVersions && operation !== "mkdir") {
      for (const [path, version] of Object.entries(await revisions())) {
        if (!expected[path] && containsEntry(item.source, path) && hidden.some(r => containsEntry(r.path, path)))
          expected[path] = version;
      }
    }
    return { ...item, ...options, expected };
  }
  async function start(kind: Dialog["kind"], path: string, ruleID?: number) {
    setNotice("");
    if (kind === "protect") {
      try {
        const res = await io.change({ action: "inspect", path });
        if (current.current === scope)
          setDialog({ kind, path, shares: res.shares });
      } catch (e) {
        setNotice(message(e));
      }
    } else setDialog({ kind, path, ruleID });
  }
  function paths(input: string[]) {
    const visible = input.filter((p) => {
      const b = blocker(p);
      return !b || b.path === p;
    });
    return [
      ...new Set([
        ...visible,
        ...rules
          .filter((r) => {
            const b = blocker(r.path);
            return !b || b.path === r.path;
          })
          .map((r) => r.path),
      ]),
    ];
  }
  return {
    state,
    rules,
    enter(nextScope: string, nextState: ReadingState) {
      ++sequence.current;
      ++navigation.current;
      readingGrants.clear();
      prepared.current = {scope: nextScope, state: nextState};
      setState(prepared.current);
    },
    ready: !scope || snapshot?.scope === scope,
    error,
    refresh,
    blocker,
    authorizePath,
    navigate,
    unlock,
    start,
    paths,
    trashBlocker: (path: string, id?: string) =>
      [...rules, ...(state.trash_rules || [])].find(
        (r) =>
          !r.open &&
          containsEntry(r.path, path) &&
          (!r.file_id || !id || r.file_id === id),
      ),
    moveOptions,
    prepareBatch,
    exportWith: (job: (grant: string) => Promise<void>) =>
      setDialog({ kind: "export", path: "", next: job }),
    dialogs: (
      <>
        {dialog && (
          <ReadingDialog
            key={`${dialog.kind}:${dialog.path}:${state.configured}`}
            dialog={dialog}
            state={state}
            close={() => {
              dialog.cancel?.();
              setDialog(null);
            }}
            submit={submit}
            forgot={() => setDialog({ kind: "mail", path: dialog.path })}
            verifyURL={io.verifyURL}
          />
        )}
        {notice && (
          <Modal
            className="reading-password-dialog"
            open
            title="阅读密码"
            onCancel={() => setNotice("")}
            footer={
              <Button type="primary" onClick={() => setNotice("")}>
                确定
              </Button>
            }
          >
            <p role="status">{notice}</p>
          </Modal>
        )}
      </>
    ),
  };
}
export type Reading = ReturnType<typeof useReadingPassword>;
export function LockMark() {
  return <LockOutlined aria-label="已设置阅读密码" className="reading-mark" />;
}
export function ReadingGate({
  ruleID,
  path,
  reading,
  back,
}: {
  path: string;
  reading: Reading;
  ruleID?: number;
  back?: () => void;
}) {
  const [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const input = useRef<InputRef>(null);
  const title = isFolder(path)
    ? "输入阅读密码解锁文件夹"
    : "输入阅读密码解锁笔记";
  return (
    <div className="reading-gate">
      {back && (
        <button className="reading-back" onClick={back}>
          ‹ 返回列表
        </button>
      )}
      <form
        aria-label={title}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          setError("");
          try {
            await reading.unlock(path, password, ruleID);
          } catch (e) {
            setError(message(e));
            input.current?.focus();
          } finally {
            setBusy(false);
          }
        }}
      >
        <LockOutlined className="reading-symbol" />
        <h2>{title}</h2>
        <Input.Password
          ref={input}
          aria-label="请输入阅读密码"
          placeholder="请输入阅读密码"
          autoComplete="off"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <p role="alert">{error}</p>}
        <Button type="primary" htmlType="submit" loading={busy} block>
          解锁
        </Button>
        {reading.state.owner && (
          <div className="reading-links">
            <button
              type="button"
              onClick={() => void reading.start("remove", path, ruleID)}
            >
              取消阅读密码
            </button>
            <button
              type="button"
              onClick={() => void reading.start("mail", path)}
            >
              忘记密码
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
function ReadingDialog({
  dialog: d,
  state,
  close,
  submit,
  forgot,
  verifyURL,
}: {
  dialog: Dialog;
  state: ReadingState;
  close: () => void;
  submit: (d: Dialog, password: string, shares: string) => Promise<void>;
  forgot: () => void;
  verifyURL: string;
}) {
  const [password, setPassword] = useState(""),
    [repeat, setRepeat] = useState(""),
    [shares, setShares] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const first = d.kind === "protect" && !state.configured;
  const title = {
    protect: "设置阅读密码",
    remove: "取消阅读密码",
    mail: "重置阅读密码",
    export: "授权本次导出",
    scope: "解锁后继续操作",
    shares: "处理已有分享",
  }[d.kind];
  const inputLabel = first ? "设置阅读密码" : "当前阅读密码";
  async function confirm() {
    if (busy) return;
    if (first) {
      const error = newReadingPasswordError(password, repeat);
      if (error) {
        setError(error);
        return;
      }
    }
    if (d.shares && !shares) {
      setError("请选择如何处理已有分享");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await submit(d, password, shares);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      className="reading-password-dialog"
      open
      getContainer={() =>
        document.querySelector<HTMLDialogElement>("dialog[open]") ||
        document.body
      }
      title={title}
      onCancel={busy ? undefined : close}
      closable={!busy}
      maskClosable={false}
      width={400}
      footer={null}
    >
      <form
        className="reading-form"
        onSubmit={(e) => {
          e.preventDefault();
          void confirm();
        }}
      >
        {d.kind === "mail" ? (
          <p>将重置链接发送至 {state.email}</p>
        ) : d.kind === "export" ? (
          <p>导出包含受保护内容，请输入阅读密码。</p>
        ) : (
          <p>
            {d.kind === "protect" && !first
              ? `使用已有阅读密码保护「${entryName(d.path)}」？`
              : `所选项目 · ${entryName(d.path)}`}
          </p>
        )}
        {d.kind === "protect" && isFolder(d.path) && (
          <p>包含此文件夹下的所有内容</p>
        )}
        {first && (
          <>
            <p>
              你所有受保护的文件和文件夹共用此密码。找回邮箱为 {state.email}。
            </p>
            <p>
              阅读密码控制 WeNote
              内的访问，已同步到本机的普通文件仍可由其他应用打开。
            </p>
            {!state.verified && (
              <a href={verifyURL} target="_blank" rel="noreferrer">
                验证邮箱
              </a>
            )}
          </>
        )}
        {(first ||
          d.kind === "remove" ||
          d.kind === "export" ||
          d.kind === "scope") && (
          <Input.Password
            autoFocus
            aria-label={inputLabel}
            placeholder={inputLabel}
            required
            autoComplete={first ? "new-password" : "off"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}
        {first && (
          <Input.Password
            aria-label="再次输入阅读密码"
            placeholder="再次输入阅读密码"
            required
            autoComplete="new-password"
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
          />
        )}
        {d.kind === "remove" && (
          <button type="button" className="reading-forgot" onClick={forgot}>
            忘记密码
          </button>
        )}
        {!!d.shares && (
          <>
            <p>
              涉及 {d.shares} 个有效分享。保留时，持链接者仍可阅读已分享的快照。
            </p>
            <Radio.Group
              value={shares}
              onChange={(e) => setShares(e.target.value)}
            >
              <Radio value="stop">
                {d.kind === "shares"
                  ? "停止相关分享并继续"
                  : "停止相关分享并设置"}
              </Radio>
              <Radio value="keep">
                {d.kind === "shares" ? "保留分享并继续" : "保留分享并设置"}
              </Radio>
            </Radio.Group>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <footer>
          <Button disabled={busy} onClick={close}>
            取消
          </Button>
          <Button
            htmlType="submit"
            type="primary"
            loading={busy}
            disabled={first && !state.verified}
          >
            {d.kind === "mail" ? "发送重置邮件" : "确定"}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}
