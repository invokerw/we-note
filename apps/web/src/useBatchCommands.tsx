import { useEffect, useRef, useState } from "react";
import { askAction } from "./actionDialog";
import { containsEntry, parentFolder } from "./entryPaths";
import type { EntryIO } from "./libraryEntries";
import {
  foldersOf,
  planBatch,
  snapshot,
  type BatchItem,
  type BatchOp,
  type BatchResult,
  type Source,
} from "./batchEntries";
import {
  BatchDialog,
  rootLabel,
  type Action,
  type BatchRequest,
  type Choice,
} from "./BatchDialog";

type Step = BatchItem & {
  status: "ready" | "sent" | "done" | "failed" | "skipped";
  reason?: string;
  receipt?: BatchResult;
};
type Job = {
  op: "move" | "copy" | "delete";
  steps: Step[];
  dir: string;
  reverse?: boolean;
  create?: BatchItem;
  created?: BatchResult;
  cleanup?: BatchItem;
  notice?: string;
  afterSync?: number;
};
const key = () => crypto.randomUUID();
const itemOf = ({
  source,
  destination,
  expected,
  identities,
  key,
}: BatchItem): BatchItem => ({
  source,
  destination,
  expected,
  identities,
  key,
});
function stored<T>(storage: Storage, name: string, fallback: T): T {
  try {
    return JSON.parse(storage.getItem(name) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}
function store(storage: Storage, name: string, value: unknown) {
  try {
    if (value == null) storage.removeItem(name);
    else storage.setItem(name, JSON.stringify(value));
  } catch {
    /* A full or private store still permits this window's operations. */
  }
}
export function useBatchCommands(
  io: EntryIO | undefined,
  paths: string[],
  folder: string | null,
  finish: (done: string[]) => void,
  browse: (p: string) => void,
) {
  const [request, setRequest] = useState<BatchRequest>(),
    [job, setJob] = useState<Job>(),
    [lastMove, setLastMove] = useState<Job>(),
    [busy, setBusy] = useState(false);
  const [clip, setClip] = useState<{
    op: "copy" | "move";
    sources: Source[];
  }>();
  const [recent, setRecent] = useState<string[]>([]),
    [warning, warn] = useState("");
  const scope = io?.batchScope,
    journal = "wenote-batch:" + scope,
    recentKey = "wenote-destinations:" + scope,
    undoKey = "wenote-last-move:" + scope;
  const locked = useRef(false),
    active = useRef(scope),
    latest = useRef(io);
  active.current = scope;
  latest.current = io;
  useEffect(() => {
    active.current = scope;
    setRecent(stored(localStorage, recentKey, []));
    const restored = stored<Job | undefined>(
      sessionStorage,
      journal,
      undefined,
    );
    setJob(restored);
    setLastMove(stored(sessionStorage, undoKey, undefined));
    const resume =
      restored?.steps.some((s) => s.status === "sent") && navigator.onLine
        ? window.setTimeout(() => {
            void runner.current(restored);
          }, 0)
        : undefined;
    setClip(undefined);
    setRequest(undefined);
    warn("");
    function otherOperation(event: Event) {
      if ((event as CustomEvent<string>).detail === scope && !locked.current) {
        setJob(undefined);
        setLastMove(undefined);
        store(sessionStorage, undoKey, null);
        store(sessionStorage, journal, null);
      }
    }
    window.addEventListener("wenote-entry-change", otherOperation);
    return () => {
      clearTimeout(resume);
      window.removeEventListener("wenote-entry-change", otherOperation);
      active.current = undefined;
    };
  }, [scope]);
  const valid = foldersOf(paths);
  const locations = recent.filter((p) => valid.has(p));
  function persist(j: Job) {
    if (active.current !== scope) return;
    setJob({ ...j, steps: [...j.steps] });
    store(sessionStorage, journal, j);
  }
  async function execute(j: Job, retry = false) {
    if (!io || locked.current) return;
    locked.current = true;
    setBusy(true);
    warn("");
    let submitted = false;
    const batch = async (op: BatchOp, items: BatchItem[]) => {
      const results = await io.batch(op, items);
      for (const result of results) {
        if (!result.error && result.completed_syncs !== undefined)
          j.afterSync = Math.max(j.afterSync ?? 0, result.completed_syncs);
      }
      return results;
    };
    try {
      const pending = j.steps.filter(
        (s) =>
          s.status === "ready" ||
          s.status === "sent" ||
          (retry && s.status === "failed"),
      );
      const draft = io.draft();
      if (
        draft &&
        j.op !== "copy" &&
        pending.some((s) => containsEntry(s.source, draft.path))
      ) {
        if (!draft.save) {
          if (
            await askAction(
              `请先在插件内保存「${draft.path}」。`,
              "返回编辑器",
              false,
              "返回选择",
            )
          ) {
            setRequest(undefined);
            draft.edit();
          }
          return;
        }
        if (
          !(await askAction(
            `「${draft.path}」有未保存的修改。`,
            "保存并继续",
            false,
            "返回选择",
          ))
        )
          return;
        const version = await draft.save();
        for (const s of pending)
          if (
            !j.reverse &&
            Object.hasOwn(s.expected, draft.path) &&
            s.status !== "sent"
          ) {
            s.expected = { ...s.expected, [draft.path]: version };
            s.key = key();
          }
      }
      // An unacknowledged request keeps its original body and id. Undo always pins the versions received from the move.
      if (retry && !j.reverse) {
        const rev = latest.current?.revisions || io.revisions;
        const changes = pending
          .filter((s) => s.status === "failed")
          .map((s) => [s, snapshot([s.source], rev)[0]] as const)
          .filter(
            ([s, n]) =>
              n && JSON.stringify(s.expected) !== JSON.stringify(n.expected),
          );
        if (
          changes.length &&
          !(await askAction(
            `以下来源内容已有变化：${changes.map(([s]) => s.source).join("、")}`,
            "使用当前版本重试",
            false,
            "取消",
          ))
        )
          return;
        for (const [s, n] of changes) {
          s.expected = n.expected;
          s.key = key();
        }
      }
      if (active.current !== scope) return;
      submitted = true;
      setRequest(undefined);
      j.notice = undefined;
      persist(j);
      if (j.create && !j.created) {
        const [made] = await batch("mkdir", [j.create]);
        if (made.error) throw Error(made.error);
        j.created = made;
        persist(j);
      }
      for (let start = 0; start < pending.length; start += 100) {
        if (active.current !== scope) break;
        const part = pending.slice(start, start + 100);
        if (!io.local && !navigator.onLine) {
          j.notice = "离线，未发送的项目可在联网后重试";
          break;
        }
        for (const step of part) {
          step.status = "sent";
          step.reason = undefined;
        }
        persist(j);
        const results = await batch(j.op, part.map(itemOf));
        const byKey = new Map(results.map((r) => [r.key, r]));
        for (const step of part) {
          const receipt = byKey.get(step.key);
          if (!receipt) continue;
          step.receipt = receipt;
          step.reason = receipt.error;
          step.status = receipt.error ? "failed" : "done";
        }
        persist(j);
      }
      if (j.cleanup && j.steps.every((s) => s.status === "done")) {
        const [removed] = await batch("delete", [j.cleanup]);
        j.notice = removed.error
          ? "已保留新文件夹：" + removed.error
          : undefined;
        j.cleanup = undefined;
      }
    } catch (e) {
      j.notice = String(e);
      if (active.current === scope) warn(String(e));
    } finally {
      if (active.current === scope && submitted) {
        persist(j);
        const completed = j.steps.filter((s) => s.status === "done");
        if (completed.length) {
          const undoable = j.op === "move" && !j.reverse ? j : undefined;
          setLastMove(undoable);
          store(sessionStorage, undoKey, undoable);
          finish(completed.map((s) => s.source));
          if (j.op === "move")
            setClip((c) => {
              if (!c) return c;
              const sources = c.sources.filter(
                (s) => !completed.some((row) => row.source === s.source),
              );
              return sources.length ? { ...c, sources } : undefined;
            });
          if (j.op !== "delete" && !j.reverse) {
            const next = [
              j.dir,
              ...stored<string[]>(localStorage, recentKey, []).filter(
                (p) => p !== j.dir,
              ),
            ].slice(0, 3);
            setRecent(next);
            store(localStorage, recentKey, next);
          }
        }
        try {
          await io.refresh();
        } catch (e) {
          warn(String(e));
        }
      }
      locked.current = false;
      if (active.current === scope) setBusy(false);
    }
  }
  const runner = useRef(execute);
  runner.current = execute;
  useEffect(() => {
    function online() {
      if (job?.steps.some((s) => s.status === "sent" || s.status === "ready"))
        void runner.current(job);
    }
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, [job]);
  function submit(req: BatchRequest, choice: Choice) {
    const j: Job = {
      op: req.action === "group" ? "move" : req.action,
      dir: choice.dir,
      steps: choice.plans.map((p) => ({
        ...p,
        key: key(),
        status: p.skip || p.invalid ? "skipped" : "ready",
        reason: p.skip || p.invalid,
      })),
    };
    if (choice.create)
      j.create = {
        key: key(),
        source: choice.create,
        destination: "",
        expected: {},
      };
    void execute(j);
  }
  function start(action: Action, sources: Source[], target?: string) {
    if (!io || !sources.length || locked.current) return;
    if (job?.steps.some((s) => s.status === "sent")) {
      warn("上一次操作仍在等待确认，请先重试未完成项。");
      return;
    }
    const dir =
      target ??
      (action === "group" &&
      sources.every(
        (s) => parentFolder(s.source) === parentFolder(sources[0].source),
      )
        ? parentFolder(sources[0].source)
        : folder || "");
    const req = { action, sources, dir, direct: target !== undefined };
    warn("");
    if (req.direct && (action === "copy" || action === "move")) {
      const plans = planBatch(action, sources, dir, paths);
      if (!plans.some((p) => p.conflict)) {
        submit(req, { dir, plans });
        return;
      }
    }
    setRequest(req);
  }
  function undo() {
    if (!lastMove || locked.current) return;
    const steps: Step[] = lastMove.steps.flatMap((s) =>
      s.receipt && s.status === "done"
        ? [
            {
              key: key(),
              source: s.destination,
              destination: s.source,
              expected: s.receipt.versions,
              identities: s.receipt.identities,
              status: "ready",
            },
          ]
        : [],
    );
    if (!steps.length) return;
    const cleanup = lastMove.created && {
      key: key(),
      source: lastMove.created.source,
      destination: "",
      expected: lastMove.created.versions,
      identities: lastMove.created.identities,
    };
    void execute({ op: "move", steps, dir: "", reverse: true, cleanup });
  }
  const done = job?.steps.filter((s) => s.status === "done").length || 0;
  const [confirmed, setConfirmed] = useState<{scope: string; count: number}>();
  const local = io?.local;
  const synced = confirmed && confirmed.scope === scope && confirmed.count > (job?.afterSync ?? 0);
  const waiting = !!local && done > 0 && !synced;
  useEffect(() => {
    if (!waiting || !local || !scope) return;
    let listening = true;
    const check = async () => {
      try {
        const count = await local.completedSyncs();
        if (listening) setConfirmed(prior =>
          prior?.scope === scope && prior.count >= count ? prior : {scope, count},
        );
      } catch {
        // Keep the receipt pending until its vault is available again.
      }
    };
    const onSync = (event: Event) => {
      if ((event as CustomEvent<string>).detail === local.vault) void check();
    };
    const onVisible = () => {
      if (!document.hidden) void check();
    };
    window.addEventListener("notebook-synced", onSync);
    document.addEventListener("visibilitychange", onVisible);
    void check();
    return () => {
      listening = false;
      window.removeEventListener("notebook-synced", onSync);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [waiting, local, scope, job?.afterSync]);
  const canUndo = !!lastMove && !job?.steps.some((s) => s.status === "sent");
  const canRetry =
    !!job &&
    (job.steps.some((s) => ["ready", "sent", "failed"].includes(s.status)) ||
      !!job.cleanup);
  const summary =
    job &&
    (job.reverse
      ? "已撤销移动"
      : { move: "已移动", copy: "已复制", delete: "已移入回收站" }[job.op]) +
      ` ${done} 项` +
      (done && !job.reverse && job.op !== "delete"
        ? `到 ${rootLabel(job.dir)}`
        : "") +
      (local && done ? (synced ? " · 已同步" : " · 已写入本地，待同步") : "");
  const feedback = (job || warning) && (
    <div className="batch-result" role="status">
      {job && (
        <>
          <strong>{summary}</strong>
          {(["skipped", "failed", "sent", "ready"] as const).map((v, i) => {
            const n = job.steps.filter((s) => s.status === v).length;
            return (
              n > 0 && (
                <span key={v}>
                  {["跳过", "失败", "等待确认", "待重试"][i]} {n} 项{" "}
                </span>
              )
            );
          })}
          {canUndo && (
            <button disabled={busy} onClick={undo}>
              撤销移动
            </button>
          )}
          {canRetry && (
            <button disabled={busy} onClick={() => void execute(job, true)}>
              重试未完成项
            </button>
          )}
          {done > 0 && !job.reverse && job.op !== "delete" && (
            <button onClick={() => browse(job.dir)}>查看位置</button>
          )}
          <details>
            <summary>操作明细</summary>
            {job.steps.map((s) => (
              <div key={s.key}>
                {s.source}
                {s.destination && ` → ${s.destination}`} ·{" "}
                {s.reason ||
                  {
                    done: "完成",
                    ready: "待重试",
                    sent: "等待确认",
                    failed: "失败",
                    skipped: "跳过",
                  }[s.status]}
              </div>
            ))}
          </details>
        </>
      )}
      {(warning || job?.notice) && <span>{warning || job?.notice}</span>}
    </div>
  );
  return {
    busy,
    clip,
    setClip,
    recent: locations,
    start,
    undo,
    canUndo,
    feedback,
    modal: request && (
      <BatchDialog
        request={request}
        paths={paths}
        recent={locations}
        close={() => setRequest(undefined)}
        submit={(choice) => submit(request, choice)}
      />
    ),
  };
}
