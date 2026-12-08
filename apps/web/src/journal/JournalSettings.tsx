import { AutoComplete, Button, Form } from "antd";
import { useMemo, useState } from "react";
import { useChoicePopup } from "../Choice";
import { foldersOf } from "../batchEntries";
import { journalDirectory } from "./files";
import type { JournalPreferences } from "./preferences";

export function JournalSettings({ preferences, paths }: {preferences: JournalPreferences; paths: string[]}) {
  const [draft, setDraft] = useState(preferences.directory);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const popup = useChoicePopup();
  const folders = useMemo(() => [...foldersOf(paths)].filter(Boolean).sort().map(path => path.slice(0, -1)), [paths]);
  function save() {
    try {
      const value = journalDirectory(draft, paths);
      preferences.setDirectory(value);
      setDraft(value);
      setError("");
      setSaved(true);
      popup.onOpenChange(false);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  }
  return <Form layout="vertical" onFinish={save}>
    <Form.Item label="日记目录" htmlFor="journal-directory" validateStatus={error ? "error" : undefined}
      help={error || undefined} extra="可选择当前库的文件夹，或输入新目录。留空表示笔记库根目录。">
      <AutoComplete id="journal-directory" aria-label="日记目录" className="wenote-choice" value={draft}
        placeholder="笔记库根目录" disabled={!preferences.ready} virtual={false} {...popup}
        getPopupContainer={trigger => trigger.parentElement!}
        options={folders.filter(folder => draft === preferences.directory || folder.includes(draft)).map(value => ({value}))}
        showSearch={{filterOption: false}}
        onChange={value => { setDraft(value); setSaved(false); setError(""); }} />
    </Form.Item>
    <Button type="primary" htmlType="submit" disabled={!preferences.ready}>保存目录</Button>
    {saved && <p role="status">日记目录已保存</p>}
  </Form>;
}
