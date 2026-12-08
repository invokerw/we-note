import assert from 'node:assert/strict';
import test from 'node:test';
import { compileTemplate, renderTemplate } from '../src/journal/templateEngine.ts';
import { defaultJournalFormats } from '../src/journal/files.ts';

const context = {period:'2026-12-07', path:'会议/产品例会.md', now:new Date(2026, 11, 8, 20, 30),
  directory:'随记', formats:{...defaultJournalFormats, day:'YYYY/MM/YYYY-MM-DD'}};
const render = (s, patch = {}, inputs = new Map()) => renderTemplate(compileTemplate(s), {...context, ...patch}, inputs);

test('补写日期、周几、设备时间、标题、自定义命名和跨年分别取正确的上下文', () => {
  const text = '{{ title }} {{ period }} {{ date }} {{ weekday }} · {{ now }}\n{{ format(date, "M月D日") }} {{ format(now,"HH:mm") }}\n{{ journalLink("day", -1) }}';
  assert.equal(render(text),'产品例会 2026-12-07 2026-12-07 星期一 · 2026-12-08 20:30\n12月7日 20:30\n[[/随记/2026/12/2026-12-06.md]]');
  assert.equal(render('{{ date }} {{ period }} {{ journalLink("month", -1) }}',{period:'2027'}), '2027-01-01 2027 [[/随记/2026-12.md]]');
  assert.equal(render('{{ lunar }} {{ festival }}', {period:'2026-02-17'}), '正月初一 春节');
  assert.match(render('{{ solarTerm }}', {period:'2026-12-22'}), /冬至/);
});

test('月索引包括闰日，年索引有十二个月，特殊路径能生成库根双链', () => {
  const list = render('{{ journalIndex("month") }}', {period:'2028-02'}).split('\n');
  assert.equal(list.length,29);
  assert.equal(list.at(-1), '- [[/随记/2028/02/2028-02-29.md]]');
  const year = render('{{ journalIndex("year") }}', {period:'2028'}).split('\n');
  assert.equal(year.length,12);
  assert.equal(year.at(-1), '- [[/随记/2028-12.md]]');
  assert.equal(render('{{ journalLink("day", 1) }}', {directory:'复盘#1[工作]%'}), '[[/复盘%231%5B工作%5D%25/2026/12/2026-12-08.md]]');
});

test('字段按名称去重，填写结果只求值一遍，代码、围栏、转义和原始换行保留', () => {
  const s = 'A {{ input("__proto__") }} / {{ input("__proto__") }}\r\n`{{ unknown }}`\r\n> ~~~md\r\n> {{ bad }}\r\n> ~~~\r\n\\{{ date }} {{ input("字面 }} 也可用") }}';
  const compiled = compileTemplate(s);
  assert.deepEqual(compiled.fields,['__proto__', '字面 }} 也可用']);
  const values = new Map([['__proto__','{{ now }}']]);
  assert.equal(renderTemplate(compiled, context, values), 'A {{ now }} / {{ now }}\r\n`{{ unknown }}`\r\n> ~~~md\r\n> {{ bad }}\r\n> ~~~\r\n{{ date }} ');
});

test('无效的变量、参数和日期给出错误，表达式指向源文行列', () => {
  for (const expr of ['{{ foo }}','{{ input(42) }}','{{ journalIndex("day") }}','{{ now() }}','{{ date','{{ format(date,"HH:mm") }}','{{ journalLink("day", 1.5) }}']) {
    assert.throws(() => render('标题\n  '+expr), /第 2 行.*第 3 列/, expr);
  }
  assert.throws(() => render('{{ date }}', {period:'2027-02-29'}));
});

test('字段名可包含 Markdown 标点，表达式旁边的代码示例继续按原文保存', () => {
  const source = '名称 {{ input("项目 `A`") }} 与 `{{ date }}`';
  assert.equal(render(source, {}, new Map([['项目 `A`','已填写']])), '名称 已填写 与 `{{ date }}`');
});
