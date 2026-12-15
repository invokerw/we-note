import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { SettingOutlined } from "@ant-design/icons";
import { Button } from "antd";
import FilePickerButton from "../FilePickerButton";
import MarkdownSettings from "../markdown/Settings";
import { markdownPreferences, type UserPreferences } from "../preferences";
import {
  defaultEditorId,
  inspectPackage,
  install,
  isMarkdownEditor,
  markdownId,
  permissionNames,
  plugins,
  setEnabled,
  uninstall,
  vditorId,
  type Plugin,
} from "./registry";

const markdownChoices = [
  { id: markdownId, name: "Markdown", description: "可视化编辑、分屏编辑和预览" },
  { id: vditorId, name: "Vditor Markdown", description: "所见即所得、分屏编辑和预览" },
  { id: defaultEditorId, name: "纯文本", description: "关闭两款 Markdown 插件，直接编辑原文" },
];

function PluginSettingsDialog({ name, children, close }: {
  name: string;
  children: ReactNode;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog ref={dialog} className="plugin-settings-dialog" aria-labelledby="plugin-settings-title"
      onCancel={event => {
        event.preventDefault();
        event.stopPropagation();
        close();
      }}>
      <header>
        <h2 id="plugin-settings-title">{name} 设置</h2>
        <button aria-label={`关闭 ${name} 设置`} onClick={close}>×</button>
      </header>
      {children}
    </dialog>
  );
}

export default function Manager({
  preferences,
  updatePluginSetting,
}: {
  preferences: UserPreferences;
  updatePluginSetting: (pluginId: string, settings: unknown) => void;
}) {
  const [items, list] = useState(plugins),
    [pending, setPending] = useState<Plugin | null>(null),
    [settingsOpen, setSettingsOpen] = useState(false),
    [error, notify] = useState("");
  const markdown = markdownPreferences(preferences);
  const selected = items.find(p => isMarkdownEditor(p.manifest.id) && p.enabled)?.manifest.id ?? defaultEditorId;
  const others = items.filter(p => !isMarkdownEditor(p.manifest.id));
  const override = others.find(p => p.enabled && p.manifest.file_extensions.includes(".md"));
  const selection = useRef(0);
  function change(fn: () => void) {
    try {
      fn();
      list(plugins());
      notify("");
    } catch (e) {
      notify(String(e));
    }
  }
  const permissions = (p: Plugin) =>
    p.manifest.capabilities.map((c) => permissionNames[c]).join("、");
  return (
    <article>
      <section className="plugin-entry markdown-editors">
        <div className="plugin-heading">
          <h2>Markdown 编辑器</h2>
          <Button icon={<SettingOutlined aria-hidden="true" />} aria-haspopup="dialog" onClick={() => setSettingsOpen(true)}>
            Markdown 设置
          </Button>
        </div>
        <p>选择本机的 .md 编辑器。两款插件共用设置。</p>
        <div role="radiogroup" aria-label="Markdown 编辑器" className="markdown-editor-options">
          {markdownChoices.map(({ id, name, description }) => (
            <label key={id}>
              <input type="radio" name="markdown-editor" aria-label={name} aria-describedby={`${id}-description`}
                value={id} checked={selected === id}
                onChange={() => change(() => id === defaultEditorId ? setEnabled(selected, false) : setEnabled(id, true))} />
              <span><strong>{name}</strong><small id={`${id}-description`}>{description}</small></span>
            </label>
          ))}
        </div>
        {override && <p role="status">本地插件「{override.manifest.name}」优先打开 .md 文件。禁用后会使用上面的选择。</p>}
        {settingsOpen && (
          <PluginSettingsDialog name="Markdown" close={() => setSettingsOpen(false)}>
            <MarkdownSettings value={markdown} vditor={selected === vditorId}
              onChange={patch => updatePluginSetting(markdownId, { ...markdown, ...patch })} />
          </PluginSettingsDialog>
        )}
      </section>
      <div className="plugin-heading">
        <h2>其他插件</h2>
        <FilePickerButton
          label="安装本地插件包"
          accept=".zip"
          onSelect={async file => {
            const ticket = ++selection.current;
            setPending(null);
            notify("");
            try {
              const candidate = await inspectPackage(file);
              if (ticket === selection.current) setPending(candidate);
            } catch (err) {
              if (ticket === selection.current) notify(String(err));
            }
          }}
        />
      </div>
      {error && <p role="alert">{error}</p>}
      {pending && (
        <section className="plugin-entry">
          <h2>
            确认安装 {pending.manifest.name} {pending.manifest.version}
          </h2>
          <p>申请权限 · {permissions(pending)}</p>
          <p>来源 · {pending.source}</p>
          <code>SHA-256 {pending.hash}</code>
          <p>适用格式 · {pending.manifest.file_extensions.join("、")}</p>
          <button
            onClick={() =>
              change(() => {
                install(pending);
                setPending(null);
              })
            }
          >
            授权并安装
          </button>
          <button onClick={() => setPending(null)}>取消</button>
        </section>
      )}
      {others.map((p) => (
        <section className="plugin-entry" key={p.manifest.id}>
          <h2>
            {p.manifest.name} <small>{p.manifest.version}</small>
          </h2>
          <p>
            {p.manifest.file_extensions.join("、") || "其他文本文件"} · API{" "}
            {p.manifest.api_version} · {p.source} ·{" "}
            {p.enabled ? "已启用" : "已禁用"}
          </p>
          <p>{permissions(p)}</p>
          {p.hash && <code>SHA-256 {p.hash}</code>}
          <div className="plugin-actions">
            {p.manifest.id !== defaultEditorId && <button
              aria-label={(p.enabled ? "禁用 " : "启用 ") + p.manifest.name}
              onClick={() =>
                change(() => setEnabled(p.manifest.id, !p.enabled))
              }
            >
              {p.enabled ? "禁用" : "启用"}
            </button>}
            {p.wasm && (
              <button onClick={() => change(() => uninstall(p.manifest.id))}>
                卸载 {p.manifest.name}
              </button>
            )}
          </div>
        </section>
      ))}
    </article>
  );
}
