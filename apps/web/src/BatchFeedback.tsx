import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { entryName } from "./entryPaths";
import type { BatchItem, BatchResult } from "./batchEntries";
import { PhoneSheet } from "./PhoneUI";

export type Step = BatchItem & {
  status: "ready" | "sent" | "done" | "failed" | "skipped";
  reason?: string;
  receipt?: BatchResult;
};
export type Job = {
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
const statusLabels = {
  done: "完成",
  ready: "待重试",
  sent: "等待确认",
  failed: "失败",
  skipped: "已跳过",
};
const verbs = { move: "移动", copy: "复制", delete: "移入回收站" };
export function batchSummary(job: Job, sync?: "待同步" | "已同步") {
  const verb = job.reverse ? "撤销移动" : verbs[job.op];
  const counts = { done: 0, failed: 0, skipped: 0, sent: 0, ready: 0 };
  for (const step of job.steps) counts[step.status]++;
  const { done, failed, skipped, sent, ready } = counts;
  const parts: string[] = [];
  if (done) {
    if (sync === "待同步") parts.push(`已在本机${verb} ${done} 项`);
    else if (job.reverse && failed) parts.push(`已还原 ${done} 项`);
    else if (
      !job.reverse &&
      job.op !== "delete" &&
      !failed &&
      !sent &&
      !ready
    ) {
      const target = entryName(job.dir);
      parts.push(
        `已将 ${done} 项${job.op === "move" ? "移入" : "复制到"}「${target}」`,
      );
    } else parts.push(`已${verb} ${done} 项`);
  }
  if (failed) {
    const conflict =
      job.reverse &&
      job.steps
        .filter((s) => s.status === "failed")
        .every((s) => s.reason?.includes("目标位置已存在同名项目"));
    parts.push(
      conflict
        ? `${done ? "另 " : ""}${failed} 项原位置已被占用`
        : `${failed} 项${done ? "" : verb}失败`,
    );
  }
  if (sent) parts.push(`${sent} 项等待确认`);
  if (ready) parts.push(`${ready} 项待重试`);
  if (skipped) {
    const here = job.steps.every(
      (s) => s.status !== "skipped" || s.reason === "已在此处",
    );
    parts.push(
      `${parts.length ? "另 " : ""}${skipped} 项${here ? "已在此处" : "已跳过"}`,
    );
  }
  if (sync && done) parts.push(sync);
  return parts.join("，");
}

type TimeoutPreference = (
  duration: number,
  actionable: boolean,
) => Promise<number>;
export function BatchToast({
  message,
  view,
  dismiss,
  timeoutPreference,
}: {
  message: string;
  view?: () => void;
  dismiss: () => void;
  timeoutPreference?: TimeoutPreference;
}) {
  const element = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState(false),
    [focused, setFocused] = useState(false);
  const duration = view ? 8000 : 3000;
  const [limit, setLimit] = useState(duration);
  const elapsed = useRef(0),
    paused = hover || focused;
  useEffect(() => {
    let current = true;
    void timeoutPreference?.(duration, !!view)
      .then((ms) => {
        if (current && Number.isFinite(ms)) setLimit(Math.max(duration, ms));
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [duration, timeoutPreference]);
  useEffect(() => {
    if (paused) return;
    const start = performance.now();
    const timer = window.setTimeout(
      dismiss,
      Math.max(0, limit - elapsed.current),
    );
    return () => {
      clearTimeout(timer);
      elapsed.current += performance.now() - start;
    };
  }, [paused, limit, dismiss]);
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const position = () =>
      element.current?.style.setProperty(
        "--keyboard-gap",
        `${Math.max(0, innerHeight - viewport.height - viewport.offsetTop)}px`,
      );
    position();
    viewport.addEventListener("resize", position);
    viewport.addEventListener("scroll", position);
    return () => {
      viewport.removeEventListener("resize", position);
      viewport.removeEventListener("scroll", position);
    };
  }, []);
  return createPortal(
    <div
      ref={element}
      className="batch-toast"
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setHover(true);
      }}
      onPointerLeave={() => setHover(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => setFocused(e.currentTarget.contains(e.relatedTarget))}
    >
      <span>{message}</span>
      {view && <button onClick={view}>查看原因</button>}
    </div>,
    document.body,
  );
}

export function BatchDetails({
  phone,
  job,
  sync,
  close,
  retry,
  browse,
}: {
  phone: boolean;
  job: Job;
  sync?: "待同步" | "已同步";
  close: () => void;
  retry?: () => void;
  browse: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, [phone]);
  const attention = (s: Step) =>
    s.status === "failed" || s.status === "sent" || s.status === "ready";
  const ordered = [
    ...job.steps.filter(attention),
    ...job.steps.filter((s) => !attention(s)),
  ];
  const showLocation =
    !job.reverse &&
    job.op !== "delete" &&
    job.steps.some((s) => s.status === "done");
  const content = (
    <div className="batch-details">
      <strong>{batchSummary(job, sync)}</strong>
      {!job.reverse && job.op !== "delete" && (
        <p>目标文件夹 · {job.dir || "我的文件夹"}</p>
      )}
      {job.notice && <p>{job.notice}</p>}
      <ul>
        {ordered.map((s) => (
          <li key={s.key}>
            <div>
              <span>{s.source}</span>
              {s.destination && s.destination !== s.source && (
                <>
                  {" "}
                  → <span>{s.destination}</span>
                </>
              )}
            </div>
            <small>{s.reason || statusLabels[s.status]}</small>
          </li>
        ))}
      </ul>
      {(retry || showLocation) && (
        <div className="batch-detail-actions">
          {retry && <button onClick={retry}>重试未完成项</button>}
          {showLocation && <button onClick={browse}>查看位置</button>}
        </div>
      )}
    </div>
  );
  return phone ? (
    <PhoneSheet title="上次文件操作" close={close} dismissLabel="关闭">
      {content}
    </PhoneSheet>
  ) : (
    createPortal(
      <dialog
        ref={dialog}
        className="entry-dialog batch-history"
        aria-label="上次文件操作"
        onCancel={close}
      >
        <h2>上次文件操作</h2>
        {content}
        <button onClick={close}>关闭</button>
      </dialog>,
      document.body,
    )
  );
}
