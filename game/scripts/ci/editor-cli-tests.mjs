import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

if (process.env.SLG_ENABLE_EDITOR_TESTS !== '1') {
  console.log('Editor-only CLI tests temporarily paused (SLG_ENABLE_EDITOR_TESTS=1 to enable).');
} else {
  const result = spawnSync(process.execPath, [
    '--test', 'tests/editor-cli.test.mjs', 'tests/map-persistence-cli.test.mjs',
    'tests/world-editor-save-multi.test.mjs',
  ], { cwd: fileURLToPath(new URL('../../', import.meta.url)), stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
