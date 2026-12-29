import { Button, Input } from "antd";
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { containsEntry, entryName, isFolder, parentFolder } from "./entryPaths";
import {
  foldersOf,
  normalized,
  planBatch,
  type Plan,
  type Source,
} from "./batchEntries";

export type Action = "move" | "copy" | "delete" | "group";
export type BatchRequest = {
  action: Action;
  sources: Source[];
  dir: string;
  direct?: boolean;
};
export type Choice = { dir: string; plans: Plan[]; create?: string };
export const rootLabel = (dir: string) => dir || "我的文件夹";
export function BatchDialog({
  request,
  paths,
  recent,
  close,
  submit,
}: {
  request: BatchRequest;
  paths: string[];
  recent: string[];
  close: () => void;
  submit: (choice: Choice) => void;
}) {
  const { action, sources } = request;
  const [dir, setDir] = useState(request.dir),
    [query, search] = useState(""),
    [name, rename] = useState("");
  const [conflicts, review] = useState(!!request.direct),
    [skip, setSkip] = useState<Set<string>>(new Set());
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const grouping = action === "group",
    deleting = action === "delete";
  const folders = foldersOf(paths),
    fixedParent =
      grouping &&
      sources.every(
        (s) => parentFolder(s.source) === parentFolder(sources[0].source),
      );
  const target = grouping ? dir + name.trim().normalize() + "/" : dir;
  const badName =
    grouping &&
    (!name.trim() ||
      /[\\/:*?"<>|\u0000-\u001f]/.test(name) ||
      /[. ]$/.test(name) ||
      [...paths, ...folders].some(
        (p) =>
          normalized(p.replace(/\/$/, "")) === normalized(target.slice(0, -1)),
      ));
  const plans = planBatch(grouping ? "move" : action, sources, target, paths);
  const collisions = plans.filter((p) => p.conflict);
  const showConflicts = conflicts && collisions.length > 0;
  const blocked = plans.find((p) => p.invalid)?.invalid;
  const disabled = !!blocked || badName || plans.every((p) => !!p.skip);
  const folderCount = sources.filter((s) => isFolder(s.source)).length;
  const insideCount = paths.filter(
    (p) =>
      !isFolder(p) &&
      sources.some((s) => isFolder(s.source) && containsEntry(s.source, p)),
  ).length;
  const term = normalized(query.trim());
  const shown = [...folders]
    .filter(
      (p) =>
        p !== "" &&
        (term ? normalized(p).includes(term) : parentFolder(p) === dir),
    )
    .sort((a, b) => a.localeCompare(b, "zh-CN", { numeric: true }));
  function choose(p: string) {
    setDir(p);
    search("");
    review(false);
    setSkip(new Set());
  }
  function destination(p: string, recentItem = false) {
    const invalid = sources.some(
      (s) =>
        isFolder(s.source) &&
        containsEntry(normalized(s.source), normalized(p)),
    );
    return (
      <button
        type="button"
        key={p}
        className="batch-folder"
        disabled={invalid}
        title={invalid ? "不能放入自身或子目录" : rootLabel(p)}
        onClick={() => choose(p)}
      >
        <i className="folder-icon" />
        {term || recentItem ? rootLabel(p) : entryName(p)}
        {invalid && <small>自身或子目录</small>}
      </button>
    );
  }
  function accept() {
    if (disabled) return;
    if (collisions.length && !conflicts) {
      review(true);
      return;
    }
    submit({
      dir: target,
      create: grouping ? target : undefined,
      plans: plans.map((p) =>
        p.conflict && skip.has(p.source) ? { ...p, skip: "跳过同名项" } : p,
      ),
    });
  }
  const title = showConflicts
    ? "处理同名项目"
    : {
        move: "移动到…",
        copy: "复制到…",
        group: "新建文件夹并移入…",
        delete: "移入回收站？",
      }[action];
  return createPortal(
    <dialog
      ref={dialog}
      className="entry-dialog batch-dialog" data-action={action}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (showConflicts) review(false);
        else close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          accept();
        }}
      >
        <h2>{title}</h2>
        {deleting ? (
          <>
            <p>将 {[
              sources.length > folderCount && `${sources.length - folderCount} 个文件`,
              folderCount > 0 && `${folderCount} 个文件夹`,
            ].filter(Boolean).join("和 ")}移入回收站。{folderCount > 0 && `文件夹内另有 ${insideCount} 个文件。`}</p>
            <ul className="selected-paths">{sources.map(s => <li key={s.source}>{s.source}</li>)}</ul>
          </>
        ) : (
          <p className="entry-location">
            已选 {sources.length} 项 · {rootLabel(dir)}
          </p>
        )}
        {showConflicts ? (
          <>
            <p>保留两者会使用下列新名称，也可以逐项跳过。</p>
            <div className="batch-choices">
              {collisions.map((p) => (
                <label key={p.source}>
                  <span>
                    {p.source} → {entryName(p.destination)}
                  </span>
                  <input
                    type="checkbox"
                    checked={skip.has(p.source)}
                    onChange={(e) => {
                      const n = new Set(skip);
                      if (e.target.checked) n.add(p.source);
                      else n.delete(p.source);
                      setSkip(n);
                    }}
                  />
                  跳过
                </label>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                setSkip(
                  new Set(
                    skip.size === collisions.length
                      ? []
                      : collisions.map((p) => p.source),
                  ),
                )
              }
            >
              {skip.size === collisions.length
                ? "全部保留两者"
                : "跳过全部同名项"}
            </button>
          </>
        ) : (
          <>
            {!deleting && !fixedParent && (
              <>
                <Input
                  aria-label="搜索目标文件夹"
                  placeholder="搜索文件夹名称或路径"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                <div className="batch-folders">
                  {!term && recent.length > 0 && (
                    <>
                      <strong>最近位置</strong>
                      {recent.map((p) => destination(p, true))}
                    </>
                  )}
                  <strong>{term ? "搜索结果" : "文件夹"}</strong>
                  <button type="button" onClick={() => choose("")}>
                    我的文件夹
                  </button>
                  {!term && dir && (
                    <button
                      type="button"
                      onClick={() => choose(parentFolder(dir))}
                    >
                      ↑ 上一级目录
                    </button>
                  )}
                  {shown.map((p) => destination(p))}
                </div>
              </>
            )}
            {grouping && (
              <label>
                文件夹名称
                <Input
                  autoFocus={fixedParent}
                  value={name}
                  onChange={(e) => rename(e.target.value)}
                />
              </label>
            )}
            {blocked && <p role="alert">{blocked}</p>}
            {plans.some((p) => p.skip) && (
              <small>{plans.filter((p) => p.skip).length} 项已在此处</small>
            )}
          </>
        )}
        <footer>
          <Button onClick={() => (showConflicts ? review(false) : close())}>
            {showConflicts ? "返回选择" : "取消"}
          </Button>
          <Button
            type="primary"
            htmlType="submit"
            danger={deleting}
            disabled={disabled}
          >
            {showConflicts
              ? skip.size
                ? "按所选处理"
                : "保留两者"
              : deleting
                ? "移入回收站"
                : grouping
                  ? `创建并移入 ${sources.length} 项`
                  : action === "move"
                    ? "移动到这里"
                    : "复制到这里"}
          </Button>
        </footer>
      </form>
    </dialog>,
    document.body,
  );
}
