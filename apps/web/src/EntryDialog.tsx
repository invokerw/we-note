import { Button, Input, Select } from "antd";
import { isMindMap, mindSuffix } from "./plugins/mindFile";
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MarkdownView } from "./markdown/Markdown";
import { decodeText, noteLimit } from "./plugins/archive";
import {
  containsEntry,
  entryName,
  formats,
  marker,
  isFolder,
  newContent,
  parentFolder,
  type EntryIO,
  type Format,
} from "./libraryEntries";

export type EntryCommand = {
  label: string;
  source: string;
  expected: Record<string, string>;
};
const MindCanvas = lazy(() => import("./plugins/MindCanvas"));
const uploads = ["上传文件", "上传文件夹"];
function copyName(path: string) {
  const name = entryName(path);
  const ext = isFolder(path) ? -1 : isMindMap(name) ? name.length - mindSuffix.length : name.lastIndexOf(".");
  return ext < 1
    ? name + " 副本"
    : name.slice(0, ext) + " 副本" + name.slice(ext);
}
export function EntryDialog({
  command,
  io,
  paths,
  createAtPath,
  onChange,
  close,
}: {
  command: EntryCommand;
  io: EntryIO;
  paths: string[];
  createAtPath?: EntryIO["write"];
  onChange: (src: string, dst: string) => void;
  close: () => void;
}) {
  const { label, source, expected } = command,
    folder = isFolder(source),
    container = folder ? source : parentFolder(source),
    format = Object.hasOwn(formats, label) ? (label as Format) : null,
    folderFormat = format === "新建文件夹";
  const destination = label === "移动到" || label === "复制",
    upload = uploads.includes(label),
    pdf = label === "导出为PDF";
  const [name, setName] = useState(
      format
        ? (createAtPath && !folderFormat ? container : "") + formats[format]
        : label === "复制"
          ? copyName(source)
          : entryName(source),
    ),
    [dir, setDir] = useState(parentFolder(source));
  const [choosingFolder, setChoosingFolder] = useState(false);
  const [error, setError] = useState(""),
    [working, setWorking] = useState(false),
    [preview, setPreview] = useState<string | null>(null),
    [files, setFiles] = useState<File[]>([]);
  const dialog = useRef<HTMLDialogElement>(null),
    running = useRef(false);
  const folders = new Set([""]);
  for (const path of paths) {
    let p = isFolder(path) ? path : parentFolder(path);
    while (p && !folders.has(p)) {
      folders.add(p);
      p = parentFolder(p);
    }
  }
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (!pdf) return;
    let live = true;
    io.read(source)
      .then((bytes) => {
        if (live) setPreview(decodeText(bytes));
      })
      .catch((e) => {
        if (live) setError(String(e));
      });
    return () => {
      live = false;
    };
  }, [pdf, source]);
  useEffect(() => {
    if (label === "下载" || label === "复制路径") {
      const frame = requestAnimationFrame(() => void submit());
      return () => cancelAnimationFrame(frame);
    }
  }, []);
  function checkName(value: string) {
    if (
      !value.trim() ||
      /[\\/:*?"<>|\u0000-\u001f]/.test(value) ||
      [".", ".."].includes(value)
    )
      throw Error("请输入有效的名称");
  }
  function checkFree(path: string) {
    const key = path.replace(/\/$/, "").normalize().toLowerCase();
    if (
      paths.some((p) => {
        const other = p.replace(/\/$/, "").normalize().toLowerCase();
        return (
          other === key ||
          other.startsWith(key + "/") ||
          (!isFolder(p) && key.startsWith(other + "/"))
        );
      })
    )
      throw Error("目标位置已存在同名项目");
  }
  async function submit() {
    if (running.current) return;
    running.current = true;
    setError("");
    setWorking(true);
    try {
      if (label === "项目信息") {
        close();
        return;
      }
      if (label === "下载")
        await io.output(entryName(source), await io.read(source));
      else if (label === "复制路径")
        await navigator.clipboard.writeText(source);
      else if (pdf) {
        await io.print(entryName(source));
        return;
      } else if (upload) {
        if (!files.length) throw Error("请先选择文件");
        const plans = files.map((file) => {
          const relative = file.webkitRelativePath || file.name;
          const path = container + relative;
          if (file.size > noteLimit) throw Error(file.name + " 超过 16 MiB");
          checkFree(path);
          return { file, path };
        });
        const written = new Set<File>();
        try {
          for (const { file, path } of plans) {
            const bytes = new Uint8Array(await file.arrayBuffer());
            await io.write(path, bytes);
            written.add(file);
          }
        } finally {
          setFiles(files.filter((f) => !written.has(f)));
          await io.refresh();
        }
        onChange("", container);
      } else if (format) {
        const value = name.trim();
        const parts = createAtPath && !folderFormat ? value.split("/") : [value];
        parts.forEach(checkName);
        const target = folderFormat || !createAtPath ? container + value : value,
          folderPath = target + "/";
        let path = folderFormat ? folderPath + marker : target;
        const ext = formats[format].slice(formats[format].indexOf("."));
        if (!folderFormat && ext && !path.toLowerCase().endsWith(ext)) path += ext;
        checkFree(folderFormat ? folderPath : path);
        const bytes = await newContent(path);
        if (folderFormat || !createAtPath) {
          await io.write(path, bytes);
          await io.refresh();
          onChange("", container);
          if (!folderFormat) await io.openCreated(path);
        } else {
          await createAtPath(path, bytes);
        }
      } else {
        const op =
          label === "删除" ? "delete" : label === "复制" ? "copy" : "move";
        let dst = "";
        if (op !== "delete") {
          checkName(name);
          dst =
            (destination ? dir : parentFolder(source)) +
            name.trim() +
            (folder ? "/" : "");
          if (folder && containsEntry(source, dst))
            throw Error("不能将文件夹放入自身或子目录");
          checkFree(dst);
        }
        await io.change(op, source, dst, expected);
        await io.refresh();
        if (op !== "copy" && folder) onChange(source, dst);
      }
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      running.current = false;
      setWorking(false);
    }
  }
  const count = paths.filter(
    (p) => !isFolder(p) && containsEntry(source, p),
  ).length;
  return createPortal(
    <dialog
      ref={dialog}
      className={"entry-dialog" + (pdf ? " print-preview" : "")}
      aria-labelledby="entry-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        if (choosingFolder) setChoosingFolder(false);
        else if (!working) close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <h2 id="entry-dialog-title">
          {format ? (folderFormat ? format : "新建" + format) : label}
        </h2>
        <p className="entry-location">
          {format || upload
            ? container || "我的文件夹"
            : source || "我的文件夹"}
        </p>
        {label === "删除" && (
          <p>
            确认删除「{entryName(source)}」
            {folder ? `及其中的 ${count} 篇笔记` : ""}？
          </p>
        )}
        {label === "项目信息" && (
          <p>
            {folder
              ? `文件夹 · ${count} 篇笔记`
              : `文件类型 · ${source.split(".").at(-1)?.toUpperCase()}`}
          </p>
        )}
        {destination && (
          <label>
            目标文件夹
            <Select aria-label="目标文件夹" value={dir} onChange={setDir} virtual={false}
              open={choosingFolder} onOpenChange={setChoosingFolder}
              onInputKeyDown={event => {
                if (choosingFolder && event.key === "Escape") {
                  event.preventDefault(); event.stopPropagation(); setChoosingFolder(false);
                }
              }}
              getPopupContainer={trigger => trigger.parentElement!}
              options={[...folders].sort().filter(path => !folder || !containsEntry(source, path))
                .map(path => ({value: path, label: path || "我的文件夹"}))} />
          </label>
        )}
        {(format || destination || label === "重命名") && (
          <label>
            {format && createAtPath && !folderFormat ? "新笔记路径" : "名称"}
            <Input
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              onFocus={(e) => e.target.select()}
            />
          </label>
        )}
        {upload && (
          <label>
            {label === "上传文件夹" ? "选择文件夹" : "选择文件"}
            <input
              type="file"
              ref={(el) => {
                if (el && label === "上传文件夹")
                  el.setAttribute("webkitdirectory", "");
              }}
              multiple
              onChange={(e) =>
                setFiles(Array.from(e.currentTarget.files || []))
              }
            />
            {files.length > 0 && <small>已选 {files.length} 个文件</small>}
          </label>
        )}
        {pdf && (
          <section className="print-sheet">
            <h1>{entryName(source)}</h1>
            {preview !== null ? (
              isMindMap(source) ? <Suspense fallback="正在载入导图…"><MindCanvas source={preview} /></Suspense> : /\.md$/i.test(source) ? (
                <MarkdownView text={preview} io={{ image: io.image }} />
              ) : (
                <pre>{preview}</pre>
              )
            ) : (
              !error && "正在载入…"
            )}
          </section>
        )}
        {error && <p role="alert">{error}</p>}
        <footer>
          <Button disabled={working} onClick={close}>
            {pdf || label === "项目信息" ? "关闭" : "取消"}
          </Button>
          {label !== "项目信息" && (
            <Button
              type="primary" htmlType="submit" danger={label === "删除"} loading={working}
              disabled={
                working ||
                (pdf && preview === null) ||
                (upload && !files.length)
              }
            >
              {pdf
                ? "打印 / 保存为 PDF"
                : label === "删除"
                  ? "确认删除"
                  : format
                    ? "创建"
                    : upload
                      ? "导入"
                      : "确定"}
            </Button>
          )}
        </footer>
      </form>
    </dialog>,
    document.body,
  );
}
