import { useCallback, useEffect, useRef, useState } from "react";
import {
  BatchDetails,
  BatchToast,
  batchSummary,
  type Job,
  type Step,
} from "./BatchFeedback";
import { askAction } from "./actionDialog";
import { containsEntry, parentFolder } from "./entryPaths";
import type { EntryIO } from "./libraryEntries";
import {
  foldersOf,
  planBatch,
  snapshot,
  type BatchItem,
  type BatchOp,
  type Source,
} from "./batchEntries";
import {
  BatchDialog,
  type Action,
  type BatchRequest,
  type Choice,
} from "./BatchDialog";

const key = () => crypto.randomUUID();
const itemOf = ({
  source,
  destination,
  expected,
  identities,
  shares,
  confirm_exposure,
  serverVersions,
  key,
}: BatchItem): BatchItem => ({
  source,
  destination,
  expected,
  identities,
  shares,
  confirm_exposure,
  serverVersions,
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
  phone: boolean,
) {
  const [request, setRequest] = useState<BatchRequest>(),
    [job, setJob] = useState<Job>(),
    [lastMove, setLastMove] = useState<Job>(),
    [busy, setBusy] = useState(false);
  const [clip, setClip] = useState<{
    op: "copy" | "move";
    sources: Source[];
  }>();
  const [recent, setRecent] = useState<string[]>([]);
  const [details, setDetails] = useState(false);
  const [toast, setToast] = useState<{
    id: number;
    announcement: string;
    warning?: string;
  }>();
  const serial = useRef(0);
  const dismiss = useCallback(() => setToast(undefined), []);
  function warn(warning: string) {
    setToast({ id: ++serial.current, announcement: warning, warning });
  }
  function showDetails() {
    dismiss();
    setDetails(true);
  }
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
    dismiss();
    setDetails(false);
    function otherOperation(event: Event) {
      if ((event as CustomEvent<string>).detail === scope && !locked.current) {
        dismiss();
        setDetails(false);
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
          .filter((s) => s.status === "failed" && !s.serverVersions)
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
      dismiss();
      setDetails(false);
      setRequest(undefined);
      j.notice = undefined;
      persist(j);
      const prepare = async (op: BatchOp, item: BatchItem) => {
        if (io.prepareBatch) Object.assign(item, await io.prepareBatch(op, itemOf(item), !!j.reverse));
      };
      if (j.create && !j.created) {
        await prepare("mkdir", j.create);
        persist(j);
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
        const sending: Step[] = [];
        for (const step of part) {
          if (step.status !== "sent") {
            try {
              await prepare(j.op, step);
            } catch (error) {
              step.status = "failed";
              step.reason = String(error);
              continue;
            }
          }
          sending.push(step);
          step.status = "sent";
          step.reason = undefined;
        }
        persist(j);
        if (!sending.length) continue;
        const results = await batch(j.op, sending.map(itemOf));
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
        await prepare("delete", j.cleanup);
        persist(j);
        const [removed] = await batch("delete", [j.cleanup]);
        j.notice = removed.error
          ? "已保留新文件夹：" + removed.error
          : undefined;
        j.cleanup = undefined;
      }
    } catch (e) {
      j.notice = String(e);
      if (!submitted && active.current === scope) warn(String(e));
    } finally {
      if (active.current === scope && submitted) {
        persist(j);
        const completed = j.steps.filter((s) => s.status === "done");
        const settled = j.steps.filter(
          (s) => s.status === "done" || s.status === "skipped",
        );
        // After replay the tree can already contain the new paths under the same file IDs.
        if (settled.length) finish(settled.flatMap(s =>
          j.op === "move" && s.status === "done" ? [s.source, s.destination] : [s.source]));
        if (completed.length || j.created) {
          let undoable: Job | undefined;
          if (j.reverse) {
            const previous = stored(sessionStorage, undoKey, lastMove);
            const remaining = previous?.steps.filter(
              (s) =>
                s.status === "done" &&
                !completed.some((r) => r.source === s.destination),
            );
            if (previous && remaining?.length)
              undoable = { ...previous, steps: remaining };
          } else if (j.op === "move" && completed.length) undoable = j;
          setLastMove(undoable);
          store(sessionStorage, undoKey, undoable);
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
        setToast({
          id: ++serial.current,
          announcement: batchSummary(j, io.local ? "待同步" : undefined),
        });
        try {
          await io.refresh();
        } catch (e) {
          j.notice = [j.notice, `列表刷新失败：${String(e)}`]
            .filter(Boolean)
            .join(" · ");
          persist(j);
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
        status: p.invalid ? "failed" : p.skip ? "skipped" : "ready",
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
    if (!canUndo || !lastMove || locked.current) return;
    if (job?.reverse && canRetry) {
      void execute(job, true);
      return;
    }
    const steps: Step[] = lastMove.steps.flatMap((s) =>
      s.receipt && s.status === "done"
        ? [
            {
              key: key(),
              source: s.destination,
              destination: s.source,
              expected: s.receipt.versions,
              identities: s.receipt.identities,
              serverVersions: s.receipt.serverVersions,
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
      serverVersions: lastMove.created.serverVersions,
    };
    void execute({ op: "move", steps, dir: "", reverse: true, cleanup });
  }
  const done = job?.steps.filter((s) => s.status === "done").length || 0;
  const [confirmed, setConfirmed] = useState<{
    scope: string;
    count: number;
  }>();
  const local = io?.local;
  const synced =
    confirmed &&
    confirmed.scope === scope &&
    confirmed.count > (job?.afterSync ?? 0);
  const waiting = !!local && done > 0 && !synced;
  useEffect(() => {
    if (!waiting || !local || !scope) return;
    let listening = true;
    const check = async () => {
      try {
        const count = await local.completedSyncs();
        if (listening)
          setConfirmed((prior) =>
            prior?.scope === scope && prior.count >= count
              ? prior
              : { scope, count },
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
  const sync = local && done ? (synced ? "已同步" : "待同步") : undefined;
  const message = toast?.warning || (job && batchSummary(job, sync));
  const undoCount =
    lastMove?.steps.filter((s) => s.status === "done").length || 0;
  const feedback = (
    <>
      <span className="batch-announcement" role="status" aria-atomic="true">
        {toast && <span key={toast.id}>{toast.announcement}</span>}
      </span>
      {toast && message && (
        <BatchToast
          key={toast.id}
          message={message}
          dismiss={dismiss}
          timeoutPreference={io?.timeoutPreference}
          view={job && (canRetry || job.notice) ? showDetails : undefined}
        />
      )}
      {details && job && (
        <BatchDetails
          phone={phone}
          job={job}
          sync={sync}
          close={() => setDetails(false)}
          retry={canRetry && !busy ? () => void execute(job, true) : undefined}
          browse={() => {
            setDetails(false);
            browse(job.dir);
          }}
        />
      )}
    </>
  );
  return {
    busy,
    clip,
    setClip,
    recent: locations,
    start,
    undo,
    canUndo: canUndo && !busy,
    undoCount,
    undoLabel: undoCount ? `撤销移动 ${undoCount} 项` : "撤销移动",
    hasDetails: !!job,
    showDetails,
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
