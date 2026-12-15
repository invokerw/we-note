import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, watch: null }, appType: 'custom' });
const { vditorSource } = await server.ssrLoadModule('/src/plugins/vditor/source.ts');
const { noteMode, saveNoteMode, defaultMarkdownPreferences } = await server.ssrLoadModule('/src/preferences.ts');
const { vditorModes } = await server.ssrLoadModule('/src/markdown/modes.ts');
const { taskOffset } = await server.ssrLoadModule('/src/markdown/document.ts');
const { sourceCommand } = await server.ssrLoadModule('/src/plugins/vditor/sourceCommand.ts');
await server.close();

test('Vditor preserves unedited source around changes, including end of file and undo', () => {
  const raw = '---\ntitle: 日记\n---\n\n# 标题\n\n- [ ] 草稿\n\n| 表格 |\n| --- |\n| 一 |\n\n末段';
  const rendered = '---\ntitle: 日记\n---\n# 标题\n\n- [ ]  草稿\n\n\n| 表格 |\n| - |\n| 一 |\n\n末段\n';
  const update = vditorSource(raw, rendered);
  assert.equal(update(rendered), raw);
  const end = rendered.replace('末段', '末段追加');
  assert.equal(update(end), raw + '追加');
  const top = end.replace('标题', '新标题');
  assert.equal(update(top), raw.replace('标题', '新标题') + '追加');
  assert.equal(update(top.replace('[ ]', '[X]')), raw.replace('标题', '新标题').replace('[ ]', '[X]') + '追加');
  assert.equal(update(rendered), raw);
  assert.equal(update(''), '');
  assert.equal(update('重写\n'), '重写\n');
  const empty = vditorSource('', '');
  assert.equal(empty('开头\n'), '开头\n');
  assert.equal(empty(''), '');
});

test('Vditor offers only instant rendering under the visual label, split and preview', () => {
  assert.deepEqual(vditorModes, [['ir', '所见即所得'], ['split', '分屏编辑'], ['read', '预览']]);
});

test('Markdown editors share default and remembered modes, including legacy Vditor notes', () => {
  const store = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => store.get(key), setItem: (key, value) => store.set(key, value),
  } });
  try {
    const mode = (vditor, writing = false, settings = defaultMarkdownPreferences) => noteMode('vault', 'note', settings, vditor, writing);
    assert.equal(mode(true), 'ir');
    assert.equal(mode(true, false, { ...defaultMarkdownPreferences, defaultMode: 'split' }), 'split');
    assert.equal(mode(true, false, { ...defaultMarkdownPreferences, defaultMode: 'read' }), 'read');
    assert.equal(mode(true, true, { ...defaultMarkdownPreferences, defaultMode: 'read' }), 'ir');
    store.set('wenote-vditor-modes-v1', JSON.stringify({ 'vault:note': 'split' }));
    assert.equal(mode(false), 'split');
    assert.equal(mode(true), 'split');
    assert.equal(mode(true, false, { ...defaultMarkdownPreferences, rememberNoteMode: false }), 'ir');
    saveNoteMode('vault', 'note', 'ir');
    assert.equal(mode(false), 'crepe');
    assert.equal(mode(true), 'ir');
    assert.equal(JSON.parse(store.get('wenote-note-modes-v1'))['vault:note'], 'crepe');
    saveNoteMode('vault', 'note', 'read');
    assert.equal(mode(true), 'read');
    assert.equal(mode(true, true), 'ir');
    assert.equal(mode(false), 'read');
    saveNoteMode('vault', 'note', 'split');
    assert.equal(mode(true), 'split');
    assert.equal(mode(false, true), 'split');
    assert.equal(noteMode('other', 'note', defaultMarkdownPreferences, true), 'ir');
  } finally { delete globalThis.localStorage; }
});

test('clearing the document removes leading whitespace that Lute did not render', () => {
  const update = vditorSource('\n\n内容\n\n', '内容\n');
  assert.equal(update(''), '');
  assert.equal(update('新内容\n'), '新内容\n');
  assert.equal(update('内容\n'), '\n\n内容\n\n');
});

test('Vditor task actions ignore fenced examples and mismatched preview counts', () => {
  const md = '```md\n- [ ] 说明\n```\n\n- [ ] 第一项\n  - [x] 子任务';
  assert.equal(taskOffset(md, 0, 2), md.indexOf('- [ ] 第一项'));
  assert.equal(taskOffset(md, 1, 2), md.indexOf('- [x] 子任务'));
  assert.equal(taskOffset(md, 0, 1), undefined);
});

test('Vditor source toolbar toggles numbered paragraphs and inserts editable formulas', () => {
  const input = { value: '甲\n乙', selectionStart: 0, selectionEnd: 3,
    setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; } };
  const editor = { focus() {}, updateValue(text) {
    input.value = input.value.slice(0, input.selectionStart) + text + input.value.slice(input.selectionEnd);
  } };
  sourceCommand(editor, input, 'ordered');
  assert.equal(input.value, '1. 甲\n2. 乙');
  sourceCommand(editor, input, 'ordered');
  assert.equal(input.value, '甲\n乙');
  input.setSelectionRange(2, 3);
  sourceCommand(editor, input, 'math');
  assert.equal(input.value, '甲\n\n$$\n乙\n$$');
  assert.equal(input.value.slice(input.selectionStart, input.selectionEnd), '乙');
});
