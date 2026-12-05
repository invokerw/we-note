import assert from 'node:assert/strict';
import { generateKeyPairSync, sign, createHash } from 'node:crypto';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildManifest } from '../../scripts/desktop-release.mjs';

// Tauri wraps the standard Minisign text files in base64.
const wrap = (text) => Buffer.from(text).toString('base64');
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const id = Buffer.from('12345678');
const key = Buffer.concat([
  Buffer.from('Ed'),
  id,
  publicKey.export({ type: 'spki', format: 'der' }).subarray(-32),
]);
const pub = wrap(`untrusted comment: test key\n${key.toString('base64')}\n`);
function signature(bytes, version = '1.10.0') {
  const sig = sign(null, createHash('blake2b512').update(bytes).digest(), privateKey);
  const comment = 'timestamp:100\tversion:' + version;
  const trusted = sign(null, Buffer.concat([sig, Buffer.from(comment)]), privateKey);
  return wrap(
    `untrusted comment: test\n${Buffer.concat([Buffer.from('ED'), id, sig]).toString('base64')}\ntrusted comment: ${comment}\n${trusted.toString('base64')}\n`,
  );
}

test('both Mac architectures and Windows receive verified tag-pinned assets; incomplete or corrupt releases fail', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'wenote-release-'));
  try {
    const mac = 'WeNote-v1.10.0-macos-universal.app.tar.gz';
    const win = 'WeNote-v1.10.0-windows-x64.exe';
    await writeFile(join(dir, 'WeNote-v1.10.0-macos-universal.dmg'), 'manual');
    for (const name of [mac, win]) {
      const bytes = Buffer.from(name);
      await writeFile(join(dir, name), bytes);
      await writeFile(join(dir, name + '.sig'), signature(bytes));
    }
    const build = () => buildManifest(dir, 'v1.10.0', 'invokerw/we-note', pub, '笔记保存修复');
    const result = await build();
    assert.equal(result.version, '1.10.0');
    assert.equal(result.notes, '笔记保存修复');
    assert.deepEqual(result.platforms['darwin-aarch64'], result.platforms['darwin-x86_64']);
    assert.equal(
      result.platforms['windows-x86_64'].url,
      `https://github.com/invokerw/we-note/releases/download/v1.10.0/${win}`,
    );
    await writeFile(join(dir, win), 'damaged');
    await assert.rejects(build);
    await writeFile(join(dir, win), win);
    await writeFile(join(dir, win + '.sig'), signature(Buffer.from(win), '1.9.0'));
    await assert.rejects(build, /签名版本/);
    await writeFile(join(dir, win + '.sig'), signature(Buffer.from(win)));
    await rm(join(dir, mac + '.sig'));
    await assert.rejects(build);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
