import assert from 'node:assert/strict';
import test from 'node:test';
import { monthDays } from '../src/journal/calendar.ts';
import { journalDirectory, journalPath, ensureJournalFile } from '../src/journal/files.ts';

test('月历从周一到周日完整覆盖闰日、六行月份和跨年补位', () => {
  for (const [year, month, first, last, count] of [
    [2024, 2, '2024-01-29', '2024-03-03', 35],
    [2026, 3, '2026-02-23', '2026-04-05', 42],
    [2026, 12, '2026-11-30', '2027-01-03', 35],
    [2021, 2, '2021-02-01', '2021-02-28', 28],
  ]) {
    const days = monthDays(year, month);
    assert.equal(days[0].key, first);
    assert.equal(days.at(-1).key, last);
    assert.equal(new Set(days.map(d => d.key)).size, count);
  }
  assert.ok(monthDays(2024, 2).some(d => d.key === '2024-02-29'));
});

test('年节、闰月、节气和中国大陆的放假调休日离线可用', () => {
  const find = (y, m, d) => monthDays(y, m).find(cell => cell.key === `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`);
  assert.match(find(2025, 7, 25).detail, /闰六月初一/);
  assert.match(find(2026, 2, 16).label, /除夕/);
  assert.match(find(2026, 2, 17).detail, /正月初一/);
  assert.equal(find(2026, 2, 17).label, '春节');
  assert.equal(find(2026, 6, 19).label, '端午节');
  assert.match(find(2026, 12, 22).detail, /冬至/);
  assert.equal(find(2026, 10, 1).duty, '休');
  assert.match(find(2026, 10, 10).detail, /国庆.*上班/);
  assert.equal(find(2026, 10, 10).duty, '班');
  assert.equal(find(2026, 10, 11).duty, undefined);
  assert.equal(find(2027, 2, 13).duty, '休');
  assert.equal(find(2027, 2, 14).duty, '班');
  assert.equal(find(2040, 10, 1).duty, undefined);
});

test('日、月、年文件位于同一指定目录，目录支持根目录和多级路径', () => {
  const folder = journalDirectory(' 记录/工作/ ');
  for (const period of ['2026-12-08', '2026-12', '2026']) {
    assert.equal(journalPath(folder, period), `记录/工作/${period}.md`);
    assert.equal(journalPath(journalDirectory(''), period), `${period}.md`);
  }
  for (const invalid of ['/绝对路径','../工作','日志//目录','日志/.git','CON','a\\b','x/'.repeat(1024)]) {
    assert.throws(() => journalDirectory(invalid));
  }
  assert.throws(() => journalDirectory('项目/计划.md/细节', ['项目/计划.md']));
});

test('缺失时创建一次，命中已有文件或并发创建时保留原文件', async () => {
  const note = {id:'existing', text:'正文'};
  const unexpected = async () => assert.fail('不应该读写文件');
  assert.equal(await ensureJournalFile(note, unexpected, unexpected), note);
  let writes = 0;
  assert.equal(await ensureJournalFile(undefined, async () => { writes++; }, async () => note), note);
  assert.equal(writes, 1);
  const collision = Error('路径冲突');
  const conflict = async () => { throw collision; };
  assert.equal(await ensureJournalFile(undefined, conflict, async () => note), note);
  await assert.rejects(ensureJournalFile(undefined, conflict, async () => undefined), collision);
  await assert.rejects(ensureJournalFile(undefined, async () => {}, async () => undefined));
});
