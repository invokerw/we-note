import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cloudStatus, defaultSelection} from '../src/cleanupSelection.ts';

test('only explicitly deleted clean copies are selected, even if the account list is empty', () => {
  const snapshot = {vaults:[{id:'live'}],deleted:['gone','dirty']};
  const copies=['live','gone','dirty','inaccessible'].map(vault=>({key:vault,vault,risks:vault==='dirty'?['草稿.md']:[]}));
  assert.deepEqual(defaultSelection(copies,snapshot),['gone']);
  assert.equal(cloudStatus('inaccessible',snapshot),'状态待确认');
  assert.deepEqual(defaultSelection(copies,null),[]);
  assert.deepEqual(defaultSelection(copies,{vaults:[]}),[]);
});

// The stock NSIS template recursively clears AppData when this flag is still set.
test('the Windows uninstaller delegates only the reviewed scope and preserves data during updates', () => {
  const hook = readFileSync(new URL('../../client/src-tauri/windows-uninstall.nsh', import.meta.url), 'utf8');
  assert.match(hook, /\$UpdateMode = 1[\s\S]*\$PassiveMode = 1[\s\S]*\$\{Silent\}[\s\S]*StrCpy \$DeleteAppDataCheckboxState 0/);
  assert.match(hook, /--review-uninstall[\s\S]*\$R0 != 17[\s\S]*Abort[\s\S]*StrCpy \$DeleteAppDataCheckboxState 0/);
});
