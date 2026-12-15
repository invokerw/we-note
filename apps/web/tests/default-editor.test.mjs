import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'vite';

test('matching enabled plugins precede the default text editor', async () => {
  const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null }, appType: 'custom' });
  let settings;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: () => settings, setItem: (_, value) => { settings = value; },
  } });
  try {
    const { handler, plugins, setEnabled, install } = await server.ssrLoadModule('/src/plugins/registry.ts');
    assert.deepEqual(plugins().map(p => p.manifest.name).sort(), ['Markdown', 'Vditor Markdown', 'Mind Elixir', '默认文本编辑器'].sort());
    for (const name of ['a.txt', 'a.json', 'a.xmind', 'a.csv', 'folder.name/README'])
      assert.equal(handler(name).manifest.name, '默认文本编辑器');
    assert.equal(handler('notes.md').manifest.name, 'Markdown');
    assert.equal(handler('a.MIND.JSON').manifest.name, 'Mind Elixir');
    setEnabled('com.wenote.md', false);
    assert.equal(handler('notes.md').manifest.name, '默认文本编辑器');
    install({ manifest: { id: 'org.example.csv', file_extensions: ['.csv'] } });
    assert.equal(handler('a.CSV').manifest.id, 'org.example.csv');
    setEnabled('org.example.csv', false);
    assert.equal(handler('a.csv').manifest.name, '默认文本编辑器');
  } finally { delete globalThis.localStorage; await server.close(); }
});

test('Markdown editors are exclusive on existing devices and still yield to local plugins', async () => {
  const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, watch: null }, appType: 'custom' });
  const store = new Map([['wenote-plugins-v1', '{"disabled":[],"packages":[]}']]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => store.get(key), setItem: (key, value) => store.set(key, value),
  } });
  try {
    const { handler, plugins, setEnabled, install, openTextDocument } = await server.ssrLoadModule('/src/plugins/registry.ts');
    const { format } = await server.ssrLoadModule('/src/mcp/formats.ts');
    const id = 'com.wenote.vditor';
    assert.equal(plugins().find(p => p.manifest.name === 'Vditor Markdown')?.enabled, false);
    assert.equal(handler('旧笔记.md').manifest.name, 'Markdown');
    setEnabled(id, true);
    const enabled = () => plugins().filter(p => [id, 'com.wenote.md'].includes(p.manifest.id) && p.enabled).map(p => p.manifest.id);
    assert.deepEqual(enabled(), [id]);
    assert.ok(JSON.parse(store.get('wenote-plugins-v1')).disabled.includes('com.wenote.md'));
    const plugin = handler('目录/测试.MD');
    assert.equal(plugin.manifest.id, id);
    assert.deepEqual(format('测试.md'), { kind: 'markdown', key: id });
    const raw = '\uFEFF# 标题\r\n\n旧正文\r\n';
    const file = openTextDocument(plugin, new TextEncoder().encode(raw));
    assert.equal(file.serialize(), raw);
    file.edit(file.text.replace('旧', '新'));
    assert.equal(file.serialize(), raw.replace('旧', '新'));
    assert.equal(openTextDocument(plugin, new Uint8Array([0xff])), null);
    assert.equal(handler('草稿.txt').manifest.name, '默认文本编辑器');
    assert.equal(handler('目录.mind.json').manifest.name, 'Mind Elixir');
    install({ manifest: { id: 'org.example.md', file_extensions: ['.md'] } });
    assert.equal(handler('note.md').manifest.id, 'org.example.md');
    setEnabled('org.example.md', false);
    assert.equal(handler('note.md').manifest.id, id);
    setEnabled('com.wenote.md', true);
    assert.deepEqual(enabled(), ['com.wenote.md']);
    assert.equal(handler('note.md').manifest.name, 'Markdown');
    setEnabled(id, false);
    assert.deepEqual(enabled(), ['com.wenote.md']);
    setEnabled('com.wenote.md', false);
    assert.deepEqual(enabled(), []);
    setEnabled(id, true);
    assert.equal(handler('note.md').manifest.id, id);
    setEnabled(id, false);
    assert.equal(handler('note.md').manifest.name, '默认文本编辑器');
    assert.deepEqual(enabled(), []);
    store.set('wenote-plugins-v1', JSON.stringify({ disabled: ['com.wenote.mind.json'], packages: [], vditor: true }));
    assert.deepEqual(enabled(), [id], '旧版同时启用时沿用实际生效的 Vditor');
    setEnabled('com.wenote.md', true);
    assert.deepEqual(enabled(), ['com.wenote.md']);
    assert.equal(handler('导图.mind.json').manifest.name, '默认文本编辑器');
  } finally { delete globalThis.localStorage; await server.close(); }
});
