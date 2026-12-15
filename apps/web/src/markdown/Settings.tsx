import Choice from "../Choice";
import { markdownModes, normalizeMarkdownMode, vditorModes } from "./modes";
import { MarkdownView } from "./MarkdownView";
import type { MarkdownFontSize, MarkdownPreferences } from "../preferences";
import { useState } from "react";
import type { MarkdownTheme } from "./themes";
import { ThemeActions, MarkdownThemeCards } from "./MarkdownThemePicker";

const sample = [
  "## 笔记索引",
  "",
  "用 `limit` 控制显示的笔记数量。",
  "",
  "```js",
  "// 最近编辑的笔记",
  'const notes = { sort: "recent", limit: 5 };',
  "```",
].join("\n");

export default function MarkdownSettings({
  value,
  vditor,
  onChange,
}: {
  value: MarkdownPreferences;
  vditor: boolean;
  onChange: (patch: Partial<MarkdownPreferences>) => void;
}) {
  const [trial, preview] = useState<MarkdownTheme | null>(null);
  const update = <K extends keyof MarkdownPreferences>(
    key: K,
    next: MarkdownPreferences[K],
  ) => onChange({ [key]: next } as Partial<MarkdownPreferences>);
  return (
    <div className="settings-panel">
      <p className="markdown-shared-info">两款编辑器共用以下设置。切换时，「可视化编辑」与「所见即所得」相互对应。</p>
      <label>
        默认打开模式
        <Choice aria-label="默认打开模式" value={value.defaultMode}
          options={(vditor ? vditorModes : markdownModes).map(([id, label]) => ({ value: normalizeMarkdownMode(id)!, label }))}
          onChange={mode => update("defaultMode", mode)} />
      </label>
      <label>
        正文字号
        <Choice aria-label="正文字号" value={value.fontSize}
          options={[{ value: "small", label: "小" }, { value: "medium", label: "标准" }, { value: "large", label: "大" }]}
          onChange={size => update("fontSize", size)} />
      </label>
      <fieldset className="markdown-theme-settings">
        <legend>正文样式</legend>
        <p>调整 Markdown 的字体、排版和内容配色，页面背景跟随应用外观。</p>
        <MarkdownThemeCards value={value.theme} trial={trial} onSelect={theme => preview(theme === value.theme ? null : theme)} />
        {trial && <ThemeActions cancel={() => preview(null)} apply={() => { update("theme", trial); preview(null); }} />}
      </fieldset>
      <label className="settings-check">
        <input
          type="checkbox"
          checked={value.rememberNoteMode}
          onChange={(e) => update("rememberNoteMode", e.target.checked)}
        />
        记住每篇笔记上次打开的模式
      </label>
      <figure
        className="document-mode theme-preview"
        data-markdown-theme={trial ?? value.theme}
        data-markdown-font-size={value.fontSize}
      >
        <figcaption>正文字号预览</figcaption>
        <MarkdownView text={sample} io={{}} />
      </figure>
      <label className="settings-check">
        <input
          type="checkbox"
          checked={value.syncScroll}
          onChange={(e) => update("syncScroll", e.target.checked)}
        />
        分屏编辑同步滚动
      </label>
      <fieldset>
        <legend>保存时自动格式化</legend>
        <label className="settings-check">
          <input
            type="checkbox"
            checked={value.autoFormatOnSave}
            onChange={(e) => update("autoFormatOnSave", e.target.checked)}
          />
          启用保存时自动格式化
        </label>
        <label className="settings-check">
          <input
            type="checkbox"
            checked={value.cjkLatinSpacing}
            onChange={(e) => update("cjkLatinSpacing", e.target.checked)}
          />
          中日韩文字与英文之间加空格
        </label>
        <label className="settings-check">
          <input
            type="checkbox"
            checked={value.cjkDigitSpacing}
            onChange={(e) => update("cjkDigitSpacing", e.target.checked)}
          />
          中日韩文字与数字之间加空格
        </label>
        <label className="settings-check">
          <input
            type="checkbox"
            checked={value.latinDigitSpacing}
            onChange={(e) => update("latinDigitSpacing", e.target.checked)}
          />
          英文与数字之间加空格
        </label>
        <label className="settings-check">
          <input
            type="checkbox"
            checked={value.trimTrailingWhitespace}
            onChange={(e) => update("trimTrailingWhitespace", e.target.checked)}
          />
          清理普通行尾空格
        </label>
        <label className="settings-check">
          <input
            type="checkbox"
            checked={value.normalizeBlankLines}
            onChange={(e) => update("normalizeBlankLines", e.target.checked)}
          />
          整理连续空行
        </label>
      </fieldset>
    </div>
  );
}
