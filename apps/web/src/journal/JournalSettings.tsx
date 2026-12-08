import { AutoComplete, Button, Form, Input, Switch, type InputRef } from "antd";
import { useMemo, useRef, useState } from "react";
import Choice, { useChoicePopup } from "../Choice";
import { templateOptions } from "./templates";
import { foldersOf } from "../batchEntries";
import { defaultJournalFormats, journalDirectory, journalKinds, journalPath, localDate, type JournalKind } from "./files";
import type { JournalPreferences } from "./preferences";
import "./settings.css";

const presets: Record<JournalKind, string[]> = {
  day: [defaultJournalFormats.day, "YYYYMMDD", "YYYY/MM/YYYY-MM-DD", "YYYY年M月D日"],
  month: [defaultJournalFormats.month, "YYYYMM", "YYYY/YYYY-MM", "YYYY年M月"],
  year: [defaultJournalFormats.year, "YYYY年", "YYYY/年度总结"],
};

export function JournalSettings({ preferences, paths }: {preferences: JournalPreferences; paths: string[]}) {
  const [folder, setFolder] = useState(preferences.directory);
  const [templateDirectory, setTemplateDirectory] = useState(preferences.templateDirectory);
  const [defaults, setDefaults] = useState(preferences.defaults);
  const [formats, setFormats] = useState(preferences.formats);
  const [kind, setKind] = useState<JournalKind>("day");
  const [custom, setCustom] = useState(false);
  const input = useRef<InputRef>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [visibilityError, setVisibilityError] = useState("");
  const popup = useChoicePopup();
  const folders = useMemo(() => [...foldersOf(paths)].filter(Boolean).sort().map(path => path.slice(0, -1)), [paths]);
  const today = localDate(new Date());
  const period = {day: today, month: today.slice(0, 7), year: today.slice(0, 4)}[kind];
  const pattern = formats[kind];
  const options = presets[kind].map(value => ({value, label: journalPath("", period, {...formats, [kind]: value}).slice(0, -3)}));
  let preview = "";
  try { preview = journalPath(journalDirectory(folder), period, formats); }
  catch { /* Incomplete inputs are validated on save. */ }
  function edited() { setSaved(false); setError(""); }
  function changePattern(value: string) {
    setFormats(previous => ({...previous, [kind]: value}));
    edited();
  }
  function save() {
    try {
      const value = journalDirectory(folder, paths);
      const directory = journalDirectory(templateDirectory, paths);
      preferences.setNaming(value, formats, directory, defaults);
      setTemplateDirectory(directory);
      setFolder(value);
      setError("");
      setSaved(true);
      popup.onOpenChange(false);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  }
  return <Form className="journal-settings" onFinish={save}>
    <div className="settings-switch-row">
      <label htmlFor="journal-shortcuts">显示日记快捷栏</label>
      <Switch id="journal-shortcuts" aria-label="显示日记快捷栏" checked={preferences.visible} onChange={value => {
        try { preferences.setVisible(value); setVisibilityError(""); }
        catch (e) { setVisibilityError(e instanceof Error ? e.message : String(e)); }
      }} />
    </div>
    {visibilityError && <p role="alert">{visibilityError}</p>}
    <div className="journal-kind-options" role="group" aria-label="笔记类型">
      {(Object.keys(journalKinds) as JournalKind[]).map(key => <Button key={key} size="small" type="text"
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
      <label htmlFor="journal-body-template">默认正文模板</label>
      <Choice id="journal-body-template" aria-label="默认正文模板" value={defaults[kind]} disabled={!preferences.ready}
        options={templateOptions(paths, templateDirectory.trim().replace(/\/$/, ""), defaults[kind])}
        onChange={value => { setDefaults({...defaults, [kind]: value}); edited(); }} />
    </div>
    <div className="journal-setting-row">
      <div><label htmlFor="journal-template-directory">模板目录</label><small>此目录及子目录中的 Markdown 文件可用作模板。</small></div>
      <Input id="journal-template-directory" value={templateDirectory} disabled={!preferences.ready} placeholder="笔记库根目录"
        onChange={e => { setTemplateDirectory(e.target.value); edited(); }} />
    </div>
    {error && <p role="alert">{error}</p>}
    <div className="journal-settings-actions">
      <Button type="primary" htmlType="submit" disabled={!preferences.ready}>保存日记设置</Button>
      {saved && <span role="status">已保存</span>}
    </div>
  </Form>;
}
