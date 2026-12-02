import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);

/** Verify the exact bytes before advertising them in a stable release. */
export async function buildManifest(directory, tag, repository, publicKey, notes) {
  if (!/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag)) throw Error('无效的正式版本标签');
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository) || !publicKey) throw Error('缺少发布仓库或更新公钥');
  const version = tag.slice(1);
  const prefix = `WeNote-${tag}-`;
  const manual = await stat(join(directory, prefix + 'macos-universal.dmg'));
  if (!manual.isFile() || !manual.size) throw Error('缺少 macOS 手动安装包');
  const scratch = await mkdtemp(join(tmpdir(), 'wenote-signature-'));
  try {
    const key = join(scratch, 'release.pub'),
      sig = join(scratch, 'update.sig');
    await writeFile(key, Buffer.from(publicKey.trim(), 'base64'));
    async function platform(suffix) {
      const name = prefix + suffix;
      const asset = join(directory, name);
      const signature = (await readFile(asset + '.sig', 'utf8')).trim();
      const decoded = Buffer.from(signature, 'base64').toString('utf8');
      await writeFile(sig, decoded);
      await exec('minisign', ['-V', '-q', '-p', key, '-m', asset, '-x', sig]);
      const comment = decoded.split(/\r?\n/)[2]?.replace(/^trusted comment: /, '');
      if (!comment?.split('\t').includes('version:' + version))
        throw Error(`签名版本与 ${tag} 不符：${name}`);
      return { url: `https://github.com/${repository}/releases/download/${tag}/${name}`, signature };
    }
    const mac = await platform('macos-universal.app.tar.gz');
    const windows = await platform('windows-x64.exe');
    return {
      version,
      notes,
      platforms: { 'darwin-aarch64': mac, 'darwin-x86_64': mac, 'windows-x86_64': windows },
    };
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const [directory, notesPath] = process.argv.slice(2);
  const manifest = await buildManifest(
    directory,
    process.env.GITHUB_REF_NAME,
    process.env.GITHUB_REPOSITORY,
    process.env.TAURI_SIGNING_PUBLIC_KEY,
    await readFile(notesPath, 'utf8'),
  );
  await writeFile(join(directory, 'latest.json'), JSON.stringify(manifest, null, 2) + '\n');
}
