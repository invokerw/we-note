import { useEffect, useState } from "react";
import { Button, Segmented, Switch } from "antd";
import { ApartmentOutlined, BranchesOutlined, CheckOutlined, PartitionOutlined, SwapOutlined } from "@ant-design/icons";
import Choice from "../Choice";
import { useColorScheme } from "../appearance";
import { appearance, choosePreset, editAppearance, palettes, presets, themePreset, type Line, type PresetColors } from "./mindAppearance";
import type { AppearanceView, Preview } from "./mindAppearanceView";
import { ColorField, Field, Pixels } from "./MindAppearanceFields";

function PreviewTree({ colors: p }: { colors: PresetColors }) {
  return <svg className="mind-preview-tree" aria-hidden="true" viewBox="0 0 120 53">
    {[0, 1, 2, 3].map(i => {
      const right = i > 1, y = i % 2 ? 39 : 14, edge = right ? 88 : 32, start = right ? 70 : 50;
      return <g key={i} stroke={p.palette[i]}>
        <path d={"M " + start + " 27 C " + (right ? 85 : 35) + " 27 " + (right ? 77 : 43) + " " + y + " " + edge + " " + y} fill="none" strokeWidth="1.7" />
        <rect x={right ? 87 : 8} y={y - 4} width="25" height="8" rx="4" fill={p.node} />
      </g>;
    })}<rect x="43" y="21" width="34" height="12" rx="5" fill={p.root} />
    <path d="M52 27h16" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
  </svg>;
}
export function MindThemeSettings({ view }: { view: AppearanceView }) {
  const scheme = useColorScheme();
  const [section, setSection] = useState("主题");
  const [trial, setTrial] = useState<Preview | null>(null);
  const [match, setMatch] = useState(0);
  const map = appearance(view.mind);
  const current = themePreset(map.preset, view.mind.theme.name)?.id;
  function preview(next: Preview | null) { setTrial(next); view.preview(next); }
  useEffect(() => {
    const detach = view.mind.historyStack?.subscribe(() => { setTrial(null); view.preview(null); });
    return () => { detach?.(); view.preview(null); };
  }, [view]);
  function recommend() {
    const order = scheme === "dark" ? [1, 5, 2, 3, 4, 0] : [2, 4, 3, 5, 0, 1];
    const preset = presets[order[match % order.length]];
    preview({ preset, palette: palettes[order[match % order.length] % palettes.length].id });
    setMatch(match + 1);
  }
  return <><p className="mind-scope">整张导图</p>
    <Segmented block aria-label="主题设置类别" options={["主题", "背景"]} value={section}
      onChange={v => { preview(null); setSection(v); }} />
    {section === "背景" ? <>
      <Field label="画布背景" reset={() => view.apply(doc => { delete editAppearance(doc).background; })}>
        <ColorField label="背景纯色" placeholder="随应用外观" value={map.background} change={v => view.apply(doc => { editAppearance(doc).background = v; })} />
      </Field>
      <p className="mind-scope">手选纯色后，切换主题会保留该颜色。重置后恢复跟随应用外观。</p>
    </> : <>
      <Button className="mind-match" block icon={<SwapOutlined />} onClick={recommend}>{trial?.palette ? "换一组" : "一键搭配"}</Button>
      <h4>内置主题</h4><div className="mind-theme-cards">{presets.map(p =>
        <button key={p.id} type="button" aria-label={p.name} aria-pressed={(trial?.preset.id ?? current) === p.id} onClick={() => preview({ preset: p })}>
          <PreviewTree colors={p[scheme]} /><span>{p.name}{current === p.id && <CheckOutlined aria-label="当前主题" />}</span>
        </button>)}</div>
      {trial && <div className="mind-preview-actions"><span>预览{trial.preset.name}</span>
        <Button size="small" onClick={() => preview(null)}>取消</Button>
        <Button size="small" type="primary" onClick={() => {
          view.apply(doc => {
            choosePreset(doc, trial.preset);
            if (trial.palette) Object.assign(editAppearance(doc), { rainbow: true, palette: trial.palette });
          }); setTrial(null);
        }}>应用</Button></div>}
      <Field label="彩虹线条"><Switch aria-label="彩虹线条" checked={map.rainbow ?? true}
        onChange={v => { preview(null); view.apply(doc => { editAppearance(doc).rainbow = v; }); }} /></Field>
      {map.rainbow !== false && <div className="mind-palettes" aria-label="线条色带">{palettes.map(p =>
        <button key={p.id} type="button" aria-label={p.name + "色带"} aria-pressed={map.palette === p.id}
          onClick={() => { preview(null); view.apply(doc => { Object.assign(editAppearance(doc), { rainbow: true, palette: p.id }); }); }}>
          <span>{p.name}</span><i aria-hidden="true">{p[scheme].map(c => <b key={c} style={{ background: c }} />)}</i>
        </button>)}</div>}
    </>}
  </>;
}
export function MindLayoutSettings({ view }: { view: AppearanceView }) {
  const { mind } = view, map = appearance(mind);
  const ids = new Set(mind.currentNodes.map(t => t.nodeObj.id));
  const firstLevel = ids.size > 0 && mind.currentNodes.every(t => t.nodeObj.parent?.id === mind.nodeData.id);
  const direction = (value: 0 | 1 | 2 | 3) => view.apply(doc => { doc.direction = value; });
  const layouts = [
    { name: "思维导图", selected: mind.direction === 2, icon: <BranchesOutlined />, run: () => direction(2) },
    { name: "逻辑结构图", selected: mind.direction < 2, icon: <PartitionOutlined />, run: () => direction(mind.direction === 0 ? 0 : 1) },
    { name: "组织结构图", selected: mind.direction === 3, icon: <ApartmentOutlined />, run: () => direction(3) },
  ];
  return <><p className="mind-scope">整张导图</p><h4>选择布局</h4>
    <div className="mind-layout-cards">{layouts.map(l => <button type="button" key={l.name} aria-pressed={l.selected} onClick={l.run}>{l.icon}<span>{l.name}</span></button>)}</div>
    {mind.direction < 2 && <Field label="逻辑图方向"><Segmented aria-label="逻辑图方向" value={mind.direction}
      options={[{ label: "向左", value: 0 }, { label: "向右", value: 1 }]} onChange={v => direction(v as 0 | 1)} /></Field>}
    {mind.direction === 2 && firstLevel && <Field label="一级分支位置">
      {(["居左", "居右"] as const).map((side, index) => <Button size="small" key={side}
        aria-pressed={mind.currentNodes.every(t => t.nodeObj.direction === index)}
        onClick={() => view.apply(doc => doc.nodeData.children?.forEach(n => { if (ids.has(n.id)) n.direction = index as 0 | 1; }))}>{side}</Button>)}
    </Field>}
    <Field label="连线样式" reset={() => view.apply(doc => { delete editAppearance(doc).line; })}>
      <Choice aria-label="连线样式" value={map.line} placeholder="随主题"
        options={[["curve", "曲线"], ["straight", "直线"], ["elbow", "折线"], ["rounded", "圆角折线"]].map(([value, label]) => ({ value, label }))}
        onChange={v => view.apply(doc => { editAppearance(doc).line = v as Line; })} />
    </Field>
    <h4>节点间距</h4>{(["gapX", "gapY"] as const).map((axis, i) => {
      const label = i ? "垂直间距" : "水平间距";
      const change = (v?: number) => view.apply(doc => { const m = editAppearance(doc); if (v === undefined) delete m[axis]; else m[axis] = v; });
      return <Field key={axis} label={label} reset={() => change()}><Pixels label={label} value={map[axis]} max={160} slider change={change} /></Field>;
    })}
  </>;
}
