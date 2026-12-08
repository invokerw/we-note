import { unified } from 'unified';
import remarkParse from 'remark-parse';
import { visit } from 'unist-util-visit';
import { Solar } from 'lunar-typescript';
import { describeDay } from './calendar.ts';
import { journalPath, localDate, type JournalFormats, type JournalKind } from './files.ts';
import { entryName } from '../entryPaths.ts';
import { noteLimit } from '../plugins/archive.ts';

type Context = {path: string; period: string; now: Date; directory: string; formats: JournalFormats};
type Variables = ReturnType<typeof variables>;
type Part = string | ((vars: Variables, inputs: ReadonlyMap<string,string>) => string);
const markdown = unified().use(remarkParse);
const pad = (value: number, size = 2) => String(value).padStart(size, '0');

function variables(context: Context) {
  const {period, now} = context;
  if (!/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(period)) throw Error('请选择有效日期');
  const [year, month = 1, day = 1] = period.split('-').map(Number);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  if (year < 1 || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) throw Error('请选择有效日期');
  const iso = date.toISOString().slice(0, 10);
  let calendar: ReturnType<typeof describeDay> | undefined;
  function link(kind: JournalKind, offset: number) {
    const shifted = new Date(date);
    if (kind === 'day') shifted.setUTCDate(day + offset);
    else if (kind === 'month') shifted.setUTCMonth(month - 1 + offset, 1);
    else shifted.setUTCFullYear(year + offset, 0, 1);
    const y = shifted.getUTCFullYear();
    if (!Number.isFinite(y) || y < 1 || y > 9999) throw Error('日期偏移超出范围');
    const key = shifted.toISOString().slice(0, {day:10,month:7,year:4}[kind]);
    const path = journalPath(context.directory, key, context.formats);
    return '[[/' + path.replace(/[%#\[\]]/g, encodeURIComponent) + ']]';
  }
  return {
    date: iso, period, title: entryName(context.path).slice(0, -3), weekday: '星期' + '日一二三四五六'[date.getUTCDay()],
    now: localDate(now) + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes()),
    calendar: () => calendar ??= describeDay(Solar.fromYmd(year, month, day)), link,
    index(unit: 'month' | 'year') {
      const last = new Date(date);
      last.setUTCMonth(month, 0);
      const count = unit === 'month' ? last.getUTCDate() : 12;
      return Array.from({length:count}, (_, i) => '- ' + (unit === 'month' ? link('day', i + 1 - day) : link('month', i + 1 - month))).join('\n');
    },
  };
}

function format(value: string, pattern: string) {
  const [y,m,d,h,min] = value.split(/[- :]/);
  const tokens: Record<string,string|undefined> = {YYYY:y,YY:y.slice(-2),MM:m,M:String(+m),DD:d,D:String(+d),HH:h,mm:min};
  return pattern.replace(/\[([^\[\]]*)\]|YYYY|YY|MM|M|DD|D|HH|mm|[A-Za-z\[\]]/g, (key, literal?: string) => {
    if (literal !== undefined) return literal;
    if (tokens[key] === undefined) throw Error('无效的日期格式 ' + key);
    return tokens[key]!;
  });
}

function expression(source: string, fields: Set<string>): Exclude<Part,string> {
  switch (source) {
    case 'title': case 'period': case 'date': case 'weekday': case 'now': return vars => vars[source];
    case 'lunar': case 'festival': case 'solarTerm': return vars => vars.calendar()[source];
  }
  const call = /^(\w+)\s*\((.*)\)$/u.exec(source);
  if (!call) throw Error('未知的模板表达式 ' + source);
  const [, name, args] = call;
  if (name === 'format') {
    const match = /^\s*(date|now)\s*,\s*("(?:\\.|[^"\\])*")\s*$/.exec(args);
    if (!match) throw Error('用法为 format(date 或 now, "格式")');
    const key = match[1] as 'date' | 'now';
    const pattern = JSON.parse(match[2]) as string;
    return vars => format(vars[key], pattern);
  }
  let values: unknown[];
  try { values = JSON.parse('[' + args + ']'); }
  catch { throw Error('请用双引号包住文字，参数之间用逗号分隔'); }
  const [first, second] = values;
  if (name === 'input' && values.length === 1 && typeof first === 'string' && first.trim()) {
    fields.add(first);
    return (_, inputs) => inputs.get(first) ?? '';
  }
  if (name === 'journalIndex' && values.length === 1 && (first === 'month' || first === 'year')) return vars => vars.index(first);
  if (name === 'journalLink' && values.length === 2 && (first === 'day' || first === 'month' || first === 'year') && typeof second === 'number' && Number.isSafeInteger(second))
    return vars => vars.link(first, second);
  throw Error('未知函数或参数错误 ' + name);
}

export function compileTemplate(source: string) {
  const parts: Part[] = [];
  const fields = new Set<string>();
  if (!source.includes('{{')) return {parts:[source], fields:[]};
  const positions: [number, number][] = [];
  visit(markdown.parse(source), node => {
    if ((node.type === 'code' || node.type === 'inlineCode') && node.position)
      positions.push([node.position.start.offset!, node.position.end.offset!]);
  });
  const token = /\{\{((?:"(?:\\[^\r\n]|[^"\\\r\n])*"|[^"}\r\n])*)\}\}/y;
  function fail(at: number, error: unknown): never {
    const lines = source.slice(0,at).split(/\r\n|\r|\n/);
    throw Error(`第 ${lines.length} 行，第 ${lines.at(-1)!.length + 1} 列 · ${error instanceof Error ? error.message : String(error)}`);
  }
  let cursor = 0;
  let codeIndex = 0;
  for (let start = source.indexOf('{{'); start !== -1; start = source.indexOf('{{', cursor)) {
    while (codeIndex < positions.length && positions[codeIndex][1] <= start) codeIndex++;
    const code = positions[codeIndex];
    if (code && code[0] <= start) {
      parts.push(source.slice(cursor, code[1]));
      cursor = code[1];
      continue;
    }
    if (source[start - 1] === '\\') {
      parts.push(source.slice(cursor, start - 1) + '{{');
      cursor = start + 2;
      continue;
    }
    parts.push(source.slice(cursor, start));
    token.lastIndex = start;
    const match = token.exec(source);
    if (!match) fail(start, '模板表达式缺少闭合括号或引号');
    try {
      const evaluate = expression(match[1].trim(), fields);
      parts.push((vars, inputs) => {
        try { return evaluate(vars, inputs); }
        catch (error) { return fail(start, error); }
      });
    } catch (error) { fail(start, error); }
    cursor = token.lastIndex;
  }
  parts.push(source.slice(cursor));
  return {parts, fields:[...fields]};
}

export function renderTemplate(template: ReturnType<typeof compileTemplate>, context: Context, inputs: ReadonlyMap<string,string>) {
  const vars = variables(context);
  let result = '';
  for (const part of template.parts) {
    result += typeof part === 'string' ? part : part(vars, inputs);
    if (result.length > noteLimit) throw Error('生成的文档超过 16 MiB');
  }
  if (result.length > noteLimit / 3 && new TextEncoder().encode(result).length > noteLimit) throw Error('生成的文档超过 16 MiB');
  return result;
}
