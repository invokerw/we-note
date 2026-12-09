import { entryPathOccupied, isPortablePath } from '../entryPaths.ts';
import { normalized } from '../batchEntries.ts';
import type { JournalKind } from './files.ts';

export const defaultTemplateDirectory = '模板';
export const emptyDefaults: Record<JournalKind, string> = {day:'blank', month:'blank', year:'blank'};
export const builtins = new Map([
  ['blank', {label:'空白', body:''}],
  ['day', {label:'每日记录', body:'# {{ date }} {{ weekday }}\n\n{{ lunar }}\n\n## 今天值得记住的事\n{{ input("一件小事") }}\n\n## 明天想做的事\n\n前一天 {{ journalLink("day", -1) }}\n'}],
  ['month', {label:'月度复盘', body:'# {{ format(date, "YYYY年M月") }} 月度复盘\n\n## 本月收获\n\n## 每日记录\n{{ journalIndex("month") }}\n\n## 下月计划\n'}],
  ['year', {label:'年度回顾', body:'# {{ format(date, "YYYY年") }} 年度回顾\n\n## 这一年的变化\n\n## 每月回顾\n{{ journalIndex("year") }}\n\n## 明年期待\n'}],
]);

export const snippets = [
  ['所选日期','date'], ['星期','weekday'], ['笔记标题','title'], ['日记周期','period'], ['创建时间','now'],
  ['农历','lunar'], ['节日','festival'], ['节气','solarTerm'], ['自定义日期格式','format(date, "M月D日")'],
  ['时分','format(now, "HH:mm")'], ['填写字段','input("一件小事")'], ['前一天的日记','journalLink("day", -1)'],
  ['本月的月记','journalLink("month", 0)'], ['本月日记列表','journalIndex("month")'], ['全年月记列表','journalIndex("year")'],
] as const;

export function isTemplateFile(path: string, directory: string) {
  return /\.md$/i.test(path) && (!directory || path.startsWith(directory + '/'));
}

export function templateOptions(paths: string[], directory: string, selected: string) {
  const files = new Set(paths.filter(path => isTemplateFile(path, directory)));
  if (!builtins.has(selected)) files.add(selected);
  return [
    ...Array.from(builtins, ([value, {label}]) => ({value, label})),
    ...Array.from(files).sort().map(path => ({value:path, label:path})),
  ];
}

export function documentPath(input: string) {
  const name = input.trim().normalize('NFC');
  const path = /\.md$/i.test(name) ? name : name + '.md';
  if (!isPortablePath(name) || !isPortablePath(path) || /^\.md$/i.test(path.split('/').at(-1)!))
    throw Error('请输入有效的库内 Markdown 路径');
  return path;
}

export type TemplateWriter = {
  authorize: (folder: string) => Promise<void>;
  list: () => Promise<string[]>;
  write: (path: string, bytes: Uint8Array) => Promise<void>;
};

export async function writeDefaultTemplates(directory: string, io: TemplateWriter) {
  const folder = directory ? directory + '/' : '';
  await io.authorize(folder);
  let paths = await io.list();
  let created = 0, kept = 0;
  try {
    for (const kind of ['day', 'month', 'year']) {
      const {label, body} = builtins.get(kind)!;
      const path = documentPath(folder + label + '.md');
      const exists = (entries: string[]) => entries.some(entry => normalized(entry) === normalized(path));
      if (exists(paths)) { kept++; continue; }
      if (entryPathOccupied(path, paths)) throw Error(`无法写入 ${path}，文件与目录重名`);
      try { await io.write(path, new TextEncoder().encode(body)); created++; }
      catch (error) {
        paths = await io.list();
        if (!exists(paths)) throw Error(`${path} · ${error instanceof Error ? error.message : String(error)}`);
        kept++; // Another device may have created the file first.
      }
    }
  } finally { if (created) await io.list(); }
  return {created, kept};
}
