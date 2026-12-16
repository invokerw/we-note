import { useEffect, useState } from "react";
import { Button, Dropdown, Tooltip, type MenuProps } from "antd";
import { BgColorsOutlined, BranchesOutlined, DownOutlined, LinkOutlined, MoreOutlined, NodeIndexOutlined, RedoOutlined, UndoOutlined, ApartmentOutlined } from "@ant-design/icons";
import type MindElixir from "mind-elixir";
import type { Detail, Topic } from "./MindMenu";

export type PanelTab = "样式" | "主题" | "布局" | "图标";
export function MindToolbar({ mind, tab, toggle, details, compact }: {
  mind: MindElixir; tab: PanelTab | null; toggle: (tab: PanelTab) => void;
  details: (node: Topic, kind: Detail) => void; compact: boolean;
}) {
  const [more, setMore] = useState(false);
  const hover = matchMedia("(hover: hover)").matches;
  const single = mind.currentNodes.length === 1 ? mind.currentNode : null;
  const commands = [
    { name: "撤销", icon: <UndoOutlined />, run: () => mind.undo(), disabled: !mind.historyStack?.canUndo },
    { name: "重做", icon: <RedoOutlined />, run: () => mind.redo(), disabled: !mind.historyStack?.canRedo },
    { name: "子主题", icon: <BranchesOutlined />, run: () => single && mind.addChild(single), disabled: !single },
    { name: "同级主题", icon: <NodeIndexOutlined />, run: () => single && mind.insertSibling("after", single), disabled: !single?.nodeObj.parent },
    { name: "关系箭头", icon: <LinkOutlined />, run: () => single && details(single, "关系箭头"), disabled: !single },
  ];
  const hidden = (name: string) => compact && name !== "撤销" && name !== "子主题";
  const actions = [
    ...commands.filter(c => hidden(c.name)),
    { name: "备注", disabled: !single, run: () => single && details(single, "备注") },
    { name: "摘要", disabled: !mind.currentNodes.length || !mind.currentNode?.nodeObj.parent, run: () => mind.createSummary() },
    { name: "图标", disabled: !mind.currentNodes.length, run: () => toggle("图标") },
    { name: "适应画布", disabled: false, run: () => mind.scaleFit() },
    ...(compact ? [{ name: "布局", disabled: false, run: () => toggle("布局") }] : []),
  ];
  const menu: MenuProps = { items: actions.map(a => ({ key: a.name, label: a.name, disabled: a.disabled })),
    onClick: ({ key }) => { setMore(false); actions.find(a => a.name === key)?.run(); } };
  useEffect(() => {
    if (!more) return;
    const back = (e: Event) => { e.preventDefault(); setMore(false); };
    window.addEventListener("wenote-choice-back", back);
    return () => window.removeEventListener("wenote-choice-back", back);
  }, [more]);
  return <div role="toolbar" aria-label="导图工具栏" className="mind-tools">
    {commands.filter(c => !hidden(c.name)).map(c =>
      <Tooltip key={c.name} title={c.name} trigger={hover ? "hover" : []} mouseEnterDelay={0.5}>
        <Button type="text" aria-label={c.name} icon={c.icon} disabled={c.disabled} onClick={c.run} />
      </Tooltip>)}
    <Dropdown menu={menu} trigger={["click"]} open={more} onOpenChange={setMore}
      getPopupContainer={target => target.closest<HTMLElement>(".native-mind")!}>
      <Button type="text" aria-label="更多" title="更多" aria-expanded={more} icon={<MoreOutlined />} />
    </Dropdown>
    <span className="mind-tools-divider" aria-hidden="true" />
    {!compact && <Tooltip title="布局" trigger={hover ? "hover" : []}><Button type="text" aria-label="布局" aria-expanded={tab === "布局"}
      icon={<ApartmentOutlined />} onClick={() => toggle("布局")} /></Tooltip>}
    <Button className="mind-theme-toggle" type="text" aria-label="主题" aria-expanded={tab === "主题"}
      icon={<BgColorsOutlined />} onClick={() => toggle("主题")}>主题 <DownOutlined /></Button>
  </div>;
}
