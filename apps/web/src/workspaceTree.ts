import { isFolder, parentFolder } from './entryPaths.ts';
import { range } from './batchEntries.ts';

const collator = new Intl.Collator('zh-CN', { numeric: true });

// Directory markers aren't required. Build each branch once, including implicit folders.
export function fileTree(paths: string[], reverse: boolean, closed: Set<string>, filtered: boolean) {
  const children = new Map<string, string[]>();
  const seen = new Set<string>();
  for (let path of paths) {
    while (path && !seen.has(path)) {
      seen.add(path);
      const parent = parentFolder(path);
      const siblings = children.get(parent) ?? [];
      siblings.push(path);
      children.set(parent, siblings);
      path = parent;
    }
  }
  const visible: string[] = [], selectable: string[] = [];
  function walk(dir: string, show: boolean) {
    const group = children.get(dir);
    if (!group) return;
    group.sort((a,b) => Number(isFolder(b)) - Number(isFolder(a)) || (reverse ? -1 : 1) * collator.compare(a,b));
    for (const path of group) {
      if (show) visible.push(path);
      if (!filtered || !isFolder(path)) selectable.push(path);
      if (isFolder(path)) walk(path, show && !closed.has(path));
    }
  }
  walk('', true);
  return { visible, selectable, children };
}

export function siblingRange(rows: string[], anchor: string, end: string) {
  const parent = parentFolder(end);
  return range(rows.filter(path => parentFolder(path) === parent), anchor, end);
}

export type Trail = { items: string[]; index: number };
export function trailAfterOpen(trail: Trail, path: string, allowed: Set<string>, target?: number): Trail {
  const at = target !== undefined && trail.items[target] === path ? target : trail.index;
  const items = trail.items.filter(item => allowed.has(item));
  let index = trail.items.slice(0, at + 1).filter(item => allowed.has(item)).length - 1;
  if (path && allowed.has(path) && items[index] !== path) {
    items.splice(index + 1, items.length, path);
    index++;
  }
  return { items, index };
}
