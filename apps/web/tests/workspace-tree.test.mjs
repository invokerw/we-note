import assert from 'node:assert/strict';
import test from 'node:test';
import { fileTree, siblingRange, trailAfterOpen } from '../src/workspaceTree.ts';

const paths = ['a/2.md', 'b/', 'a/10.md', 'a/c/1.md', 'a/c/', 'root.md'];
test('tree synthesizes missing parents, retains empty folders and sorts each level', () => {
  const tree = fileTree(paths, false, new Set(['a/c/']), false);
  assert.deepEqual(tree.visible, ['a/', 'a/c/', 'a/2.md', 'a/10.md', 'b/', 'root.md']);
  assert.deepEqual(tree.selectable, ['a/', 'a/c/', 'a/c/1.md', 'a/2.md', 'a/10.md', 'b/', 'root.md']);
  assert.deepEqual(fileTree(paths, true, new Set(['a/']), false).visible, ['b/', 'a/', 'root.md']);
  assert.deepEqual(siblingRange(tree.visible, 'a/', 'root.md'), ['a/', 'b/', 'root.md']);
  assert.deepEqual(siblingRange(tree.visible, 'a/2.md', 'root.md'), ['root.md']);
});
test('filtered paths show ancestry but only matching files are eligible, even under a collapsed branch', () => {
  const tree = fileTree(['a/2.md', 'a/c/1.md'], false, new Set(['a/c/']), true);
  assert.deepEqual(tree.visible, ['a/', 'a/c/', 'a/2.md']);
  assert.deepEqual(tree.selectable, ['a/c/1.md', 'a/2.md']);
});
test('document navigation keeps forward history on back, truncates on a new open and drops inaccessible files', () => {
  const visible = new Set(['x','y','z']);
  const trail = { items: ['x','y','z'], index: 2 };
  const back = trailAfterOpen(trail, 'y', visible, 1);
  assert.deepEqual(back, { items: ['x','y','z'], index: 1 });
  assert.deepEqual(trailAfterOpen(back, 'x', visible), { items: ['x','y','x'], index: 2 });
  assert.deepEqual(trailAfterOpen(back, 'y', new Set(['y'])), { items: ['y'], index: 0 });
});
