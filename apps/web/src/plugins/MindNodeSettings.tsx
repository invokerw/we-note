import { Button } from "antd";
import type { CSSProperties } from "react";
import Choice from "../Choice";
import { appearance, editAppearance, editLook, markerGroups, nodeLook, setBorder, borderParts, toggleMarker, visitNodes, type Border, type MapNode, type NodeLook, type Shape } from "./mindAppearance";
import type { AppearanceView } from "./mindAppearanceView";
import { ColorField, Field, Pixels } from "./MindAppearanceFields";

const shapes = { underline: "下划线", rectangle: "矩形", rounded: "圆角矩形", pill: "胶囊" };
const borders = { none: "无", solid: "实线", dashed: "虚线", dotted: "点线" };
const options = (values: Record<string, string>) => Object.entries(values).map(([value, label]) => ({ value, label }));
export function MindNodeSettings({ view, icons }: { view: AppearanceView; icons: boolean }) {
  const { mind } = view;
  const selection = mind.currentNodes.map(t => t.nodeObj), ids = selection.map(n => n.id);
  const map = appearance(mind);
  if (!ids.length) return <p className="mind-scope">先选择节点</p>;
  const parent = selection[0].parent;
  const siblings = parent && selection.every(n => n.parent?.id === parent.id) ? parent.children : undefined;
  function setNodes(fn: (node: MapNode, look: NodeLook) => void) {
    const targets = new Set(ids);
    view.apply(doc => {
      const map = editAppearance(doc);
      visitNodes(doc.nodeData, n => { if (targets.has(n.id)) fn(n, editLook(map, n.id)); });
    });
  }
  function common<T>(get: (n: MapNode, look: NodeLook) => T) {
    const values = selection.map(n => get(n, nodeLook(map, n.id)));
    const mixed = values.some(v => v !== values[0]);
    return { value: mixed ? undefined : values[0], mixed };
  }
  const shape = common((_, look) => look.shape), radius = common((_, look) => look.radius);
  const fill = common(n => n.style?.background);
  const border = <K extends keyof Border>(field: K) => common((n, look) => look.border?.[field] ?? borderParts(n.style?.border)[field]);
  const stroke = border("style"), width = border("width"), color = border("color");
  const setStroke = <K extends keyof Border>(field: K, value?: Border[K]) => setNodes((n, look) => setBorder(n, look, field, value));
  const setFill = (value?: string) => setNodes(n => {
    if (value) (n.style ??= {}).background = value;
    else if (n.style) delete n.style.background;
  });
  return <>
    <div className="mind-scope"><span>{ids.length === 1 ? selection[0].topic : "已选 " + ids.length + " 个节点"}</span>
      {siblings && <Button type="link" size="small" onClick={() => {
        const all = new Set(siblings.map(n => n.id));
        const visible = Array.from(mind.nodes.querySelectorAll<typeof mind.currentNodes[number]>(".me-tpc")).filter(t => all.has(t.nodeObj.id));
        mind.clearSelection(); mind.selectNodes(visible);
      }}>选中同级（{siblings.length}）</Button>}</div>
    {icons ? markerGroups.map(group => <section key={group.id} className="mind-marker-group">
      <h4>{group.name}</h4><div className="mind-marker-grid">{group.items.map(item => {
        const has = ids.filter(id => nodeLook(map, id).markers?.includes(item.id)).length;
        return <button key={item.id} type="button" aria-label={item.label} title={item.label}
          aria-pressed={has === ids.length ? true : has ? "mixed" : false}
          onClick={() => view.apply(doc => toggleMarker(editAppearance(doc), ids, group, item.id))}>
          <span aria-hidden="true" className="mind-marker" style={{ "--marker-color": item.color, "--marker-progress": item.progress === undefined ? undefined : item.progress + "%" } as CSSProperties}>{item.symbol}</span>
        </button>;
      })}</div></section>) : <>
      <h4>节点样式</h4>
      <Field label="形状" reset={() => setNodes((_, look) => { delete look.shape; })}>
        <Choice aria-label="形状" value={shape.value} placeholder={shape.mixed ? "多个值" : "随主题"} options={options(shapes)} onChange={value => setNodes((_, look) => { look.shape = value as Shape; })} />
      </Field>
      <Field label="填色" reset={() => setFill()}><ColorField label="节点填色" {...fill} change={setFill} />
        <Button size="small" type="link" onClick={() => setFill("transparent")}>透明</Button></Field>
      <Field label="圆角" reset={() => setNodes((_, look) => { delete look.radius; })}>
        <Pixels label="圆角" {...radius} max={64} change={value => setNodes((_, look) => { look.radius = value; if (value !== undefined) look.shape = "rounded"; })} />
      </Field>
      <h4>边框</h4>
      <Field label="边框样式" reset={() => setStroke("style")}>
        <Choice aria-label="边框样式" value={stroke.value} placeholder={stroke.mixed ? "多个值" : "随主题"} options={options(borders)} onChange={v => setStroke("style", v)} />
      </Field>
      <Field label="边框颜色" reset={() => setStroke("color")}><ColorField label="边框颜色" {...color} change={v => setStroke("color", v)} /></Field>
      <Field label="边框宽度" reset={() => setStroke("width")}><Pixels label="边框宽度" {...width} max={12} change={v => setStroke("width", v)} /></Field>
    </>}
  </>;
}
