import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const { parse } = createRequire(new URL('../../apps/web/package.json', import.meta.url))('yaml');
function workflow(name) {
  return parse(readFileSync(new URL(`../../.github/workflows/${name}.yml`, import.meta.url), 'utf8'));
}
const { jobs, on, concurrency } = workflow('release');

test('only duplicate pushes share an acceptance run, without cancelling releases', () => {
  const acceptance = workflow('phase1');
  assert.deepEqual(acceptance.on, ['push', 'pull_request', 'workflow_dispatch']);
  assert.equal(acceptance.concurrency?.['cancel-in-progress'], true);
  assert.match(acceptance.concurrency.group, /github\.event_name == 'push' && github\.sha \|\| github\.run_id/);
  assert.deepEqual(on, { push: { tags: ['v[0-9]+.[0-9]+.[0-9]+'] } });
  assert.equal(concurrency['cancel-in-progress'], false);
  assert.deepEqual(jobs.release.needs, ['client', 'ios', 'server']);
});

test('Apple release builds use separate runner pools and switch on retry', () => {
  const mac = jobs.client.strategy.matrix.include.find(({ platform }) => platform === 'macos-universal');
  assert.equal(mac.target, 'universal-apple-darwin');
  assert.equal(mac.os, 'macos-latest');
  assert.match(jobs.client['runs-on'], /matrix\.platform == 'macos-universal' && github\.run_attempt > 1 && 'macos-26-intel' \|\| matrix\.os/);
  const ios = workflow('ios').jobs.iphone;
  assert.match(ios['runs-on'], /github\.ref_type == 'tag' && github\.run_attempt == 1 && 'macos-26-intel' \|\| 'macos-15'/);
  assert.ok(ios.steps.some(step => step.run?.includes('-verify_arch arm64')));
});

test('native builds push by digest and leave the tag to the merge job', () => {
  const build = jobs['server-build'];
  assert.ok(build, 'expected parallel native server builds');
  assert.deepEqual(build.strategy.matrix.include, [
    { arch: 'amd64', os: 'ubuntu-24.04' },
    { arch: 'arm64', os: 'ubuntu-24.04-arm' },
  ]);
  assert.equal(build['runs-on'], '${{ matrix.os }}');
  assert.ok(!build.steps.some(step => step.uses?.startsWith('docker/setup-qemu-action')));
  const { with: inputs } = build.steps.find(step => step.uses?.startsWith('docker/build-push-action'));
  assert.equal(inputs.platforms, 'linux/${{ matrix.arch }}');
  assert.match(inputs.outputs, /push-by-digest=true/);
  assert.match(inputs.outputs, /push=true/);
  assert.equal(inputs.tags, undefined);
  for (const { arch } of build.strategy.matrix.include) {
    assert.equal(build.outputs[arch], '${{ steps.digest.outputs.' + arch + ' }}');
  }
  assert.equal(jobs.server.needs, 'server-build');
  assert.ok(jobs.server.steps.some(step => step.run?.includes('for platform in linux/amd64 linux/arm64;')
    && step.run.includes('docker run --pull=always') && step.run.includes('check-login.py')));
});

test('the final tag is created once from two distinct digests, never a partial build', () => {
  const merge = jobs.server.steps.find(step => step.run?.includes('docker buildx imagetools create'));
  assert.ok(merge, 'expected a manifest assembly step');
  assert.equal(merge.env.AMD64, '${{ needs.server-build.outputs.amd64 }}');
  assert.equal(merge.env.ARM64, '${{ needs.server-build.outputs.arm64 }}');
  const repo = 'ghcr.io/invokerw/we-note';
  const image = `${repo}:v1.17.0`;
  const amd64 = `sha256:${'a'.repeat(64)}`;
  const arm64 = `sha256:${'b'.repeat(64)}`;
  function assemble(amdDigest, armDigest) {
    return spawnSync('bash', ['-e', '-c', `docker() { printf '%s\\n' "$@"; }\n${merge.run}`], {
      encoding: 'utf8', env: { IMAGE: image, AMD64: amdDigest, ARM64: armDigest },
    });
  }
  const result = assemble(amd64, arm64);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.trim().split('\n'), [
    'buildx', 'imagetools', 'create', '--tag', image, `${repo}@${amd64}`, `${repo}@${arm64}`,
  ]);
  for (const pair of [['', arm64], [amd64, ''], ['sha256:123', arm64], [amd64, 'sha256:123'], [amd64, amd64]]) {
    const failed = assemble(...pair);
    assert.notEqual(failed.status, 0);
    assert.equal(failed.stdout, '');
  }
});
