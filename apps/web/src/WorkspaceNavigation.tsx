import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { LeftOutlined, RightOutlined, MenuFoldOutlined, MenuUnfoldOutlined, FolderOutlined } from '@ant-design/icons';
import type { usePanes } from './LibraryUI';
import { entryName, parentFolder } from './entryPaths';
import { trailAfterOpen, type Trail } from './workspaceTree';

export type Navigation = {
  panes: ReturnType<typeof usePanes>;
  scope: string;
  title: string;
  local?: boolean;
  readable: string[];
  open: (path: string) => Promise<boolean>;
  browse: (dir: string) => Promise<boolean>;
};
const emptyTrail: Trail = { items: [], index: -1 };
function useNavigation({ panes, scope, title, local, readable, open, browse }: Navigation) {
  const valid = useMemo(() => new Set(readable), [readable]);
  const [trail, setTrail] = useState(emptyTrail);
  const [recent, setRecent] = useState<string[]>([]);
  const pending = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    pending.current = undefined;
    setTrail(emptyTrail);
    setRecent([]);
  }, [scope]);
  useLayoutEffect(() => {
    if (trail.items.some(path => !valid.has(path))) {
      pending.current = undefined;
      setTrail(previous => trailAfterOpen(previous, '', valid));
    }
    if (recent.some(path => !valid.has(path))) setRecent(previous => previous.filter(path => valid.has(path)));
  }, [valid, trail, recent]);
  function opened(path: string) {
    if (!valid.has(path)) return;
    const target = pending.current;
    pending.current = undefined;
    setTrail(previous => trailAfterOpen(previous, path, valid, target));
    setRecent(previous => [path, ...previous.filter(p => p !== path)]);
  }
  async function reveal(dir: string, path?: string) {
    if (await browse(dir)) panes.reveal(dir, path);
  }
  async function go(delta: number) {
    const index = trail.index + delta;
    const path = trail.items[index];
    if (path && valid.has(path)) {
      pending.current = index;
      if (!await open(path) && pending.current === index) pending.current = undefined;
    }
  }
  return { panes, scope, title, local, recent, opened, go, browse, reveal,
    back: trail.index > 0, forward: trail.index + 1 < trail.items.length };
}
const Context = createContext<ReturnType<typeof useNavigation> | null>(null);
export function WorkspaceNavigation({ navigation, children }: { navigation: Navigation; children: ReactNode }) {
  const value = useNavigation(navigation);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export const useLibraryNavigation = () => useContext(Context)!;

export function TreeToggle() {
  const { panes } = useLibraryNavigation();
  const label = panes.columns === 1 ? '退出专注' : panes.treeVisible ? '收起文件树' : '展开文件树';
  return <button type="button" aria-label={label} title={label} onClick={panes.toggleTree}>
    {panes.treeVisible ? <MenuFoldOutlined /> : <MenuUnfoldOutlined />}
  </button>;
}

export function DocumentTrail({ path, width, busy }: { path: string; width: number; busy: boolean }) {
  const { reveal, title, go, back, forward } = useLibraryNavigation();
  const dirs = [];
  for (let dir = parentFolder(path); dir; dir = parentFolder(dir)) dirs.unshift(dir);
  const shown = width < 640 ? [] : width < 950 ? dirs.slice(-1) : dirs.slice(-3);
  return <nav className="document-trail" aria-label="文档路径">
    <TreeToggle />
    {width >= 520 && <>
      <button aria-label="后退" title="后退" disabled={busy || !back} onClick={() => go(-1)}><LeftOutlined /></button>
      <button aria-label="前进" title="前进" disabled={busy || !forward} onClick={() => go(1)}><RightOutlined aria-hidden="true" /></button>
    </>}
    {width >= 640 && <>
      <button className="path-link" aria-label="定位到根目录" title={title} onClick={() => reveal('')}>{title}</button>
      {dirs.length > shown.length && <span aria-hidden="true">› …</span>}
      {shown.map(dir => <span key={dir} className="trail-folder">
        <span aria-hidden="true">›</span><button className="path-link" aria-label={`定位到 ${dir}`} title={dir} onClick={() => reveal(dir)}>
          <FolderOutlined aria-hidden="true" /><span>{entryName(dir)}</span>
        </button>
      </span>)}
      <span aria-hidden="true">›</span>
    </>}
  </nav>;
}
