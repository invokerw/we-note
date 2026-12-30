import { AutoComplete, Button, Form, Input, Switch, type InputRef } from "antd";
import { useMemo, useRef, useState } from "react";
import Choice, { useChoicePopup } from "../Choice";
import { isTemplateFile, selectedTemplate, templateOptions, writeDefaultTemplates, type TemplateWriter } from "./templates";
import { foldersOf } from "../batchEntries";
import { defaultJournalFormats, journalDirectory, journalKinds, journalPath, journalPeriod, journalShortcuts, localDate, type JournalKind } from "./files";
import type { JournalPreferences, ShortcutSettings } from "./preferences";
import "./settings.css";

const kinds = Object.keys(journalKinds) as JournalKind[];
const shortcutOptions = kinds.map(value => ({value, label: journalShortcuts[value]}));
const presets: Record<JournalKind, string[]> = {
  day: [defaultJournalFormats.day, "YYYYMMDD", "YYYY/MM/YYYY-MM-DD", "YYYY年M月D日"],
  month: [defaultJournalFormats.month, "YYYYMM", "YYYY/YYYY-MM", "YYYY年M月"],
  year: [defaultJournalFormats.year, "YYYY年", "YYYY/年度总结"],
};

type SettingsProps = {preferences: JournalPreferences; paths: string[]};

function vaultDirectories(paths: string[], savedDirectory = "") {
  const folders = foldersOf(paths);
  if (savedDirectory) folders.add(`${savedDirectory}/`);
  return [...folders].sort().map(path => path.slice(0, -1));
}

export function TemplateDirectorySettings({ preferences, paths }: SettingsProps) {
  const [error, setError] = useState("");
  const options = useMemo(() => vaultDirectories(paths, preferences.templateDirectory)
    .map(value => ({value, label: value || "笔记库根目录"})), [paths, preferences.templateDirectory]);

  function selectDirectory(value: string) {
    try {
      preferences.setTemplateDirectory(value, paths);
      setError("");
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  }
  return <div className="journal-settings">
    <div className="journal-setting-row">
      <div><label htmlFor="journal-template-directory">模板目录</label>
        <small id="template-directory-help">此目录及子目录中的 Markdown 文件可用作模板。</small></div>
      <Choice id="journal-template-directory" aria-describedby="template-directory-help" value={preferences.templateDirectory}
        options={options} disabled={!preferences.ready} onChange={selectDirectory} />
    </div>
    {error && <p role="alert">{error}</p>}
    {preferences.syncError && <small role="status">{preferences.syncError}</small>}
  </div>;
}

export type JournalSettingsProps = SettingsProps & { writer?: TemplateWriter };
export function JournalSettings({ preferences, paths, writer }: JournalSettingsProps) {
  const [draftFolder, setFolder] = useState<string>();
  const [draftDefaults, setDefaults] = useState<Partial<typeof preferences.defaults>>({});
  const [draftFormats, setFormats] = useState<Partial<typeof preferences.formats>>({});
  const folder = draftFolder ?? preferences.directory;
  const defaults = {...preferences.defaults, ...draftDefaults};
  const formats = {...preferences.formats, ...draftFormats};
  const [writing, setWriting] = useState(false);
  const [written, setWritten] = useState('');
  const [kind, setKind] = useState<JournalKind>("day");
  const [custom, setCustom] = useState(false);
  const input = useRef<InputRef>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [shortcutError, setShortcutError] = useState("");
  const popup = useChoicePopup();
  const folders = useMemo(() => vaultDirectories(paths).filter(Boolean), [paths]);
  const period = journalPeriod(localDate(new Date()), kind);
  const template = selectedTemplate(defaults[kind], paths, preferences.templateDirectory);
  const unavailable = template === 'blank' && isTemplateFile(defaults[kind], preferences.templateDirectory);
  const pattern = formats[kind];
  const options = presets[kind].map(value => ({value, label: journalPath("", period, {...formats, [kind]: value}).slice(0, -3)}));
  let preview = "";
  try { preview = journalPath(journalDirectory(folder), period, formats); }
  catch { /* Incomplete inputs are validated on save. */ }
  function changeShortcuts(changes: Partial<ShortcutSettings>) {
    try { preferences.setShortcuts(changes); setShortcutError(""); }
    catch (e) { setShortcutError(e instanceof Error ? e.message : String(e)); }
  }
  function edited() { setSaved(false); setError(""); }
  function changePattern(value: string) {
    setFormats(previous => ({...previous, [kind]: value}));
    edited();
  }
  function save() {
    try {
      const value = journalDirectory(folder, paths);
      preferences.setNaming(value, formats, unavailable ? defaults : {...defaults, [kind]:template});
      setFolder(undefined); setDefaults({}); setFormats({});
      setError("");
      setSaved(true);
      popup.onOpenChange(false);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  }
  return <Form className="journal-settings" onFinish={save}>
    <div className="settings-switch-row">
      <label htmlFor="journal-shortcuts">显示日记快捷栏</label>
      <Switch id="journal-shortcuts" disabled={!preferences.ready} aria-label="显示日记快捷栏" checked={preferences.visible}
        onChange={visible => changeShortcuts({visible})} />
    </div>
    {preferences.visible && <div className="journal-setting-row">
      <div><label htmlFor="journal-shortcut">快捷入口</label>
        <small id="journal-shortcut-help">选择后立即生效，其他周期可从日历打开。</small></div>
      <Choice<JournalKind> id="journal-shortcut" aria-describedby="journal-shortcut-help" value={preferences.shortcut}
        disabled={!preferences.ready} options={shortcutOptions} onChange={shortcut => changeShortcuts({shortcut})} />
    </div>}
    {shortcutError && <p role="alert">{shortcutError}</p>}
    <div className="journal-kind-options" role="group" aria-label="笔记类型">
      {kinds.map(key => <Button key={key} size="small" type="text"
        aria-pressed={kind === key} onClick={() => { setKind(key); setCustom(false); }}>{journalKinds[key]}</Button>)}
    </div>
    <div className="journal-setting-row">
      <div><label htmlFor="journal-date-format">日期格式</label><small>选择{journalKinds[kind]}的命名方式</small></div>
      <Choice id="journal-date-format" aria-label="日期格式" value={!custom && presets[kind].includes(pattern) ? pattern : "custom"}
        disabled={!preferences.ready} options={[...options, {value: "custom", label: "自定义格式"}]}
        onChange={value => {
          setCustom(value === "custom");
          if (value === "custom") input.current?.focus();
          else changePattern(value);
        }} />
    </div>
    <div className="journal-setting-row">
      <div><label htmlFor="journal-custom-format">自定义格式</label>
        <details><summary>时间格式参考</summary>
          <p><code>YYYY</code> 四位年，<code>YY</code> 两位年。<code>MM</code> 和 <code>DD</code> 补零，<code>M</code> 和 <code>D</code> 使用原数字。用 <code>/</code> 分隔目录，固定英文用方括号包起。</p>
        </details>
      </div>
      <Input id="journal-custom-format" ref={input} aria-label="自定义格式" disabled={!preferences.ready}
        value={pattern} onChange={e => changePattern(e.target.value)} spellCheck={false} autoComplete="off" />
      {preview && <p className="journal-example" aria-live="polite">示例路径 <output>{preview}</output></p>}
    </div>
    <div className="journal-setting-row">
      <div><label htmlFor="journal-directory">日记目录</label><small>可选择或输入目录，留空存到笔记库根目录。</small></div>
      <AutoComplete id="journal-directory" aria-label="日记目录" className="wenote-choice" value={folder}
        placeholder="笔记库根目录" disabled={!preferences.ready} virtual={false} {...popup}
        getPopupContainer={trigger => trigger.parentElement!}
        options={folders.filter(value => folder === preferences.directory || value.includes(folder)).map(value => ({value}))}
        showSearch={{filterOption: false}}
        onChange={value => { setFolder(value); edited(); }} />
    </div>
    <div className="journal-setting-row">
      <div><label htmlFor="journal-body-template">默认正文模板</label>
        <small>在笔记库中编辑模板，再从这里选择对应的 .md 文件。</small></div>
      <div className="journal-template-actions">
      <Choice id="journal-body-template" aria-label="默认正文模板" value={unavailable ? undefined : template} placeholder="请选择正文模板" disabled={!preferences.ready}
        options={templateOptions(paths, preferences.templateDirectory)}
        onChange={value => { setDefaults(previous => ({...previous, [kind]: value})); edited(); }} />
      <Button htmlType="button" aria-label="写入默认模板" aria-busy={writing} loading={writing}
        disabled={!preferences.ready || !writer || writing} title={`写入到${preferences.templateDirectory || '笔记库根目录'}，保留同名文件`}
        onClick={async () => {
          if (writing || !writer) return;
          setWriting(true); setWritten(''); setError('');
          try {
            const {created, kept} = await writeDefaultTemplates(preferences.templateDirectory, writer);
            setWritten(`${preferences.templateDirectory || '笔记库根目录'} · 写入 ${created} 个，保留 ${kept} 个`);
          } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
          finally { setWriting(false); }
        }}>写入默认模板</Button>
      {written && <small role="status">{written}</small>}</div>
    </div>
    {error && <p role="alert">{error}</p>}
    {preferences.syncError && <small role="status">{preferences.syncError}</small>}
    <div className="journal-settings-actions">
      <Button type="primary" htmlType="submit" disabled={!preferences.ready}>保存日记设置</Button>
      {saved && <span role="status">已保存</span>}
    </div>
  </Form>;
}
