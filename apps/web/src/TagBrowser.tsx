import { Button, Input, Tree, type TreeDataNode } from "antd";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type Key, type ReactNode } from "react";
import { useTags } from "./TagLibrary";
import { tagKey, type TagNode } from "./tags";

const parent = (key: string) => key.slice(0, Math.max(0, key.lastIndexOf("/")));

export function TagBrowser({
  visible,
  choose,
  drawer,
  title,
}: {
  title: boolean;
  visible: boolean;
  choose(name: string): void;
  drawer: ReactNode;
}) {
  const tags = useTags();
  const [filter, setFilter] = useState("");
  const [byName, setByName] = useState(false);
  const [expanded, setExpanded] = useState<Key[]>([]);
  const scroll = useRef(0),
    list = useRef<HTMLDivElement>(null);
  const needle = tagKey(filter.trim().replace(/^#/, ""));
  const ensure = tags?.ensure;
  useEffect(() => {
    if (visible) ensure?.();
  }, [visible, ensure]);
  const { roots, ancestors, names } = useMemo(() => {
    const nodes = [...(tags?.nodes ?? [])].sort(
      (a, b) => (!byName && b.count - a.count) || a.key.localeCompare(b.key, "zh-CN", { numeric: true }),
    );
    const ancestors = new Set<string>();
    if (needle)
      for (const node of nodes) {
        if (!node.key.includes(needle)) continue;
        for (let p = parent(node.key); p; p = parent(p)) ancestors.add(p);
      }
    const roots: TreeDataNode[] = [],
      items = new Map<string, TreeDataNode>(),
      names = new Map<string, string>();
    for (const { key, name, count } of nodes) {
      if (needle && !ancestors.has(key) && !key.includes(needle)) continue;
      const label = key.includes("/") ? name.split("/").at(-1) : "#" + name;
      names.set(key, name);
      items.set(key, {
        key,
        title: (
          <span className="tag-tree-label" aria-label={`#${name}，${count} 篇`} title={"#" + name}>
            <span>{label}</span>
            <small>{count}</small>
          </span>
        ),
      });
    }
    for (const [key, item] of items) {
      const folder = items.get(parent(key));
      if (folder) (folder.children ??= []).push(item);
      else roots.push(item);
    }
    return { roots, ancestors, names };
  }, [tags?.nodes, byName, needle]);
  useLayoutEffect(() => {
    if (visible && list.current) list.current.scrollTop = scroll.current;
  }, [visible, roots]);
  if (!visible) return null;
  return (
    <>
      {title && (
        <div className="tag-heading">
          {drawer}
          <strong>标签</strong>
        </div>
      )}
      <div className="tag-filter">
        <Input
          allowClear
          placeholder="筛选标签"
          aria-label="筛选标签"
          value={filter}
          onChange={(e) => {
            scroll.current = 0;
            setFilter(e.target.value);
          }}
        />
        <Button type="text" aria-label="切换标签排序" onClick={() => setByName(!byName)}>
          {byName ? "按名称" : "按篇数"} ⇅
        </Button>
      </div>
      <div
        className="list-scroll tag-tree"
        ref={list}
        onScroll={(e) => {
          scroll.current = e.currentTarget.scrollTop;
        }}
      >
        {tags?.error ? (
          <p role="alert">
            {tags.error} <Button onClick={tags.retry}>重试</Button>
          </p>
        ) : !tags?.nodes ? (
          <p role="status">正在整理标签…</p>
        ) : !tags.nodes.length ? (
          <p>还没有标签。在 Markdown 笔记中写下 #读书 并保存。</p>
        ) : !roots.length ? (
          <p>
            没有匹配的标签 <Button onClick={() => setFilter("")}>清空筛选</Button>
          </p>
        ) : (
          <Tree
            blockNode
            treeData={roots}
            selectedKeys={[]}
            expandedKeys={needle ? [...ancestors] : expanded}
            onExpand={(keys) => {
              if (!needle) setExpanded(keys);
            }}
            onSelect={(_, { node }) => choose(names.get(String(node.key))!)}
          />
        )}
      </div>
    </>
  );
}

export function TagChoices({
  nodes,
  selected,
  choose,
  label,
}: {
  nodes: TagNode[];
  selected: number;
  choose(name: string): void;
  label: string;
}) {
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (selected >= 0) list.current?.children[selected]?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  return (
    <div ref={list} className="tag-choices" role="listbox" aria-label={label}>
      {nodes.map((node, i) => (
        <button
          type="button"
          role="option"
          aria-selected={i === selected}
          key={node.key}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => choose(node.name)}
        >
          <span>#{node.name}</span>
          <small>{node.count} 篇</small>
        </button>
      ))}
    </div>
  );
}
