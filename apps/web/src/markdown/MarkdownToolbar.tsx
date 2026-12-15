import { useEffect, useState, type RefObject } from "react";
import { Button, Dropdown, Tooltip, type MenuProps } from "antd";
import {
  ApartmentOutlined, FormatPainterOutlined, BoldOutlined, CheckSquareOutlined, CodeOutlined, DownOutlined,
  FileTextOutlined, FontSizeOutlined, FunctionOutlined, ItalicOutlined, LinkOutlined, MenuOutlined,
  MinusOutlined, MoreOutlined, OrderedListOutlined, PictureOutlined, SearchOutlined, StrikethroughOutlined,
  TableOutlined, UnorderedListOutlined,
} from "@ant-design/icons";
import { MermaidTemplates } from "./MermaidTemplates";
import { markdownThemes, type MarkdownTheme } from "./themes";
import { ThemeActions } from "./MarkdownThemePicker";
import { delimiters, markdownToolbarGroups, markdownToolbarMoreActions, visibleAction, type ActionId, type ActionOptions, type MarkId, type ToolbarAction } from "./toolbar";

const icons = {
  bold: <BoldOutlined />, italic: <ItalicOutlined />, strike: <StrikethroughOutlined />,
  heading: <FontSizeOutlined />, quote: <span aria-hidden="true" className="md-quote-icon">❝</span>,
  bullet: <UnorderedListOutlined />, ordered: <OrderedListOutlined />, task: <CheckSquareOutlined />,
  link: <LinkOutlined />, image: <PictureOutlined />, "inline-code": <CodeOutlined />,
  "code-block": <FileTextOutlined />, table: <TableOutlined />, "horizontal-rule": <MinusOutlined />,
  math: <FunctionOutlined />, mermaid: <ApartmentOutlined />,
};
const headings = Array.from({ length: 7 }, (_, level) => ({ key: "heading-" + level, label: level ? "H" + level + " 标题" : "正文" }));

export function MarkdownToolbar({ width, reading, outline, find, run, activeMarks, themeButton, themeOpen, trial, toggleTheme, cancel, apply }: {
  width: number; reading: boolean; outline?: () => void; find?: () => void;
  run: (id: ActionId, options?: ActionOptions) => void; activeMarks: readonly MarkId[];
  themeButton: RefObject<HTMLButtonElement | HTMLAnchorElement | null>; themeOpen: boolean; trial: MarkdownTheme | null;
  toggleTheme: () => void; cancel: () => void; apply: () => void;
}) {
  const [choosingDiagram, chooseDiagram] = useState(false);
  const [menu, setMenu] = useState<"heading" | "more" | null>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (event: Event) => { event.preventDefault(); setMenu(null); };
    window.addEventListener("wenote-choice-back", close);
    return () => window.removeEventListener("wenote-choice-back", close);
  }, [menu]);
  const previewBar = !!trial && !themeOpen;
  const touch = matchMedia("(pointer: coarse), (max-width: 720px)").matches;
  const groups = markdownToolbarGroups.map(group => ({
    label: group.label, shown: group.actions.filter(a => visibleAction(a.id, width, touch)),
    hidden: group.actions.filter(a => !visibleAction(a.id, width, touch)),
  }));
  function item(action: ToolbarAction) {
    return { key: action.id, label: action.label, icon: <span aria-hidden="true">{icons[action.id]}</span>, children: action.id === "heading" ? headings : undefined };
  }
  const moreItems: MenuProps["items"] = groups.filter(g => g.hidden.length).map(g => ({
    type: "group", label: g.label, children: g.hidden.map(item),
  }));
  moreItems.push(...markdownToolbarMoreActions.map(item));
  const select: MenuProps["onClick"] = ({ key }) => {
    setMenu(null);
    if (key.startsWith("heading-")) run("heading", { level: Number(key.slice(8)) });
    else if (key === "mermaid") chooseDiagram(true);
    else run(key as ActionId);
  };
  const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";
  const toolbar = <div className="markdown-toolbar" role="toolbar" aria-label={reading ? "Markdown 阅读工具" : "Markdown 编辑工具"}
    onMouseDown={event => event.preventDefault()}>
    {!previewBar && (reading ? <>
      {outline && <Button type="text" aria-label="目录" icon={<MenuOutlined />} onClick={outline}>目录</Button>}
      {find && <Button type="text" aria-label="查找" icon={<SearchOutlined />} onClick={find}>查找</Button>}
    </> : <>
      {groups.filter(g => g.shown.length).map(group => <span className="markdown-toolbar-group" key={group.label} role="group" aria-label={group.label}>
        {group.shown.map(action => action.id === "heading" ?
          <Dropdown key={action.id} trigger={["click"]} open={menu === "heading"} onOpenChange={open => setMenu(open ? "heading" : null)}
            menu={{ items: headings, onClick: select }}>
            <Button type="text" aria-haspopup="menu" aria-label="标题" title="标题" icon={icons.heading}><DownOutlined className="md-heading-caret" /></Button>
          </Dropdown> :
          <Tooltip key={action.id} title={action.label + (action.id === "bold" ? " · " + shortcut + "B" : action.id === "italic" ? " · " + shortcut + "I" : "")}>
            <Button type="text" aria-label={action.label} aria-pressed={action.id in delimiters ? activeMarks.includes(action.id as MarkId) : undefined}
              icon={icons[action.id]} onClick={() => run(action.id)} />
          </Tooltip>)}
      </span>)}
      <Dropdown trigger={["click"]} open={menu === "more"} onOpenChange={open => setMenu(open ? "more" : null)} menu={{ items: moreItems, triggerSubMenuAction: "click", onClick: select }}>
        <Button type="text" className="markdown-toolbar-more" aria-label="更多 Markdown 工具" aria-expanded={menu === "more"} icon={<MoreOutlined />}>更多</Button>
      </Dropdown>
    </>)}
    <Button type="text" ref={themeButton} className="markdown-theme-button" aria-label="正文样式" title="正文样式" aria-expanded={themeOpen}
      icon={<FormatPainterOutlined />} onClick={toggleTheme}>{previewBar ? markdownThemes.find(t => t.id === trial)?.name : width >= 900 ? "正文样式" : "样式"} <DownOutlined /></Button>
    {previewBar && <ThemeActions cancel={cancel} apply={apply} />}
  </div>;
  return <>
    {toolbar}
    {choosingDiagram && <MermaidTemplates close={() => chooseDiagram(false)} insert={diagram => run("mermaid", { diagram })} />}
  </>;
}
