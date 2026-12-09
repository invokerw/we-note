import { FindBinding, useFindMessage } from "../find/binding";
import { textareaSurface } from "../find/textareaFind";
import { lazy, Suspense, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { MindImages } from "./mindFile";
import { TextFile } from "../markdown/textFile";
import { decodeText, utf8, type ExportFile } from "./archive";
import { Popup } from "../LibraryUI";
import { handler, invoke, type DocumentAction } from "./registry";
const MindCanvas = lazy(() => import("./MindCanvas"));

export type PluginDraft = {key:string; text:string; base:string};
export function PluginEditor({
  path,
  bytes,
  images,
  save,
  saveHost,
  saver,
  draft,
  draftKey,
  actionHost,
  output,
  dirty,
  notify,
}: {
  path: string;
  bytes: Uint8Array;
  images?: MindImages;
  save: (bytes: Uint8Array) => Promise<void>;
  draft?: {current:PluginDraft | null};
  draftKey?:string;
  saver?: {current: (()=>Promise<void>) | null};
  saveHost: HTMLElement | null;
  actionHost: HTMLElement | null;
  output: ExportFile;
  dirty: (v: boolean) => void;
  notify: (msg: string) => void;
}) {
  const [plugin] = useState(() => handler(path));
  const { capabilities: caps, id } = plugin.manifest;
  const [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [text, setText] = useState(""),
    [modified, setModified] = useState(false);
  const originalMindText = useRef("");
  const file = useRef(new TextFile("")),
    savedText = useRef(""),
    original = useRef(bytes),
    live = useRef(true),
    locked = useRef(false);
  useEffect(() => {
    let active = true;
    live.current = true;
    async function open() {
      const data = plugin.wasm ? await invoke(plugin, "open", bytes) : bytes;
      const doc = new TextFile(decodeText(data));
      if (active) {
        file.current = doc;
        savedText.current = doc.text;
        if(draft && draft.current?.key===draftKey && draft.current && draft.current.base===doc.text){
          doc.edit(draft.current.text);setModified(true);dirty(true);
        }
        originalMindText.current = doc.text;
        setText(doc.text);
        setReady(true);
      }
    }
    open().catch((e) => {
      if (active) setError(String(e));
    });
    return () => {
      active = false;
      live.current = false;
    };
  }, [bytes, plugin]);
  function mark(v: boolean) {
    setModified(v);
    dirty(v);
  }
  function edit(value: string) {
    if(draft && draftKey)draft.current=value===savedText.current?null:{key:draftKey,text:value,base:savedText.current};
    file.current.edit(value);
    setText(value);
    mark(value !== savedText.current);
  }
  async function encoded() {
    if (file.current.text === savedText.current) return original.current;
    const data = utf8.encode(file.current.serialize());
    return plugin.wasm ? invoke(plugin, "serialize", data) : data;
  }
  async function run(fn: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      if (live.current) notify(String(e));
    } finally {
      locked.current = false;
      if (live.current) setBusy(false);
    }
  }
  async function persist() {
    const submitted = file.current.text;
    const data = await encoded();
    if (!live.current) return;
    await save(data);
    if (live.current) {
      original.current = data;
      savedText.current = submitted;
      if(draft && draftKey)draft.current=file.current.text===submitted?null:{key:draftKey,base:submitted,text:file.current.text};
      mark(file.current.text !== submitted);
    }
  }
  useEffect(() => {
    if (!saver) return;
    saver.current = async () => {
      if (!ready || locked.current) throw Error("正在处理文件，请稍后重试");
      await persist();
    };
    return () => {saver.current = null;};
  });
  const isMind = id === "com.wenote.mind.json";
  const find = useContext(FindBinding), textarea = useRef<HTMLTextAreaElement>(null);
  useFindMessage(error ? "正文不可用" : undefined);
  useEffect(() => {
    if (ready && !isMind && !error && textarea.current) return find?.attach(textareaSurface(textarea.current));
  }, [find, ready, isMind, error]);
  useEffect(() => { if (!isMind) find?.changed(); }, [text, find, isMind]);
  function saveChanges() {
    if (modified || file.current.text !== savedText.current) void run(persist);
  }
  const exportCurrent = () => run(async () => output(name, await encoded()));
  const name = path.split("/").at(-1)!;
  const actions = ready ? plugin.manifest.actions ?? [] : [];
  function execute(action: DocumentAction) {
    void run(async () => {
      const input = utf8.encode(file.current.text);
      const result = decodeText(await invoke(plugin, `action_${action.id}`, input));
      if (!live.current) return;
      if (action.kind === "message") notify(result);
      else edit(result.replace(/\r\n?/g, "\n"));
    });
  }
  const buttons = actions.map(action => (
    <button key={action.id} title={action.label} disabled={busy} onClick={() => execute(action)}>{action.label}</button>
  ));
  if (!isMind) {
    const canExport = ready && caps.includes("export");
    buttons.push(<button key="file-copy" disabled={busy} onClick={canExport ? exportCurrent : () => run(() => output(name, original.current))}>
      {canExport ? "导出当前文件" : "下载原文件"}
    </button>);
  }
  return (
    <section
      className={isMind ? "plugin-document mind-plugin-document" : "plugin-document"}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === "s") {
          e.preventDefault();
          e.stopPropagation();
          if (id === "com.wenote.mind.json" && e.target instanceof HTMLElement && e.target.isContentEditable) e.target.blur();
          if (ready && (modified || file.current.text !== savedText.current) && caps.includes("serialize"))
            void run(persist);
        }
      }}
    >
      {saveHost && ready && caps.includes("serialize") && createPortal(
        <button className="save-button" disabled={busy || !modified} onClick={saveChanges}>
          {modified ? "保存" : "已保存"}
        </button>, saveHost,
      )}
      {actionHost && buttons.length > 0 && createPortal(<>
        <span className="plugin-primary-action">{buttons[0]}</span>
        <div className={buttons.length === 1 ? "plugin-overflow only-primary" : "plugin-overflow"}>
          <Popup label="文件操作" icon="文件操作">
            <span className="plugin-folded-action">{buttons[0]}</span>{buttons.slice(1)}
          </Popup>
        </div>
      </>, actionHost)}
      <div inert={busy}>
        {error ? (
          <p role="alert">{error}</p>
        ) : ready ? (
          isMind ? (
            <Suspense fallback="正在载入导图…"><MindCanvas source={originalMindText.current} images={images} change={edit}
              exportFile={caps.includes("export") ? exportCurrent : undefined} /></Suspense>
          ) : (
            <textarea ref={textarea}
              aria-label={plugin.wasm ? "插件文档" : plugin.manifest.name}
              value={text}
              readOnly={!caps.includes("edit")}
              onChange={(e) => edit(e.target.value)}
            />
          )
        ) : (
          <p>正在打开文件…</p>
        )}
      </div>
    </section>
  );
}
