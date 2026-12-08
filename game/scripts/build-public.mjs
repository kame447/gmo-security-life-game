import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const game = fileURLToPath(new URL('../', import.meta.url));
const dist = join(game, 'dist-public');
const git = args => execFileSync('git', args, { cwd: game, encoding: 'utf8' }).trim();
execFileSync('npm', ['run', 'build', '--', '--mode', 'public'], { cwd: game, stdio: 'inherit' });
// The tutorial is the only public/ subtree intended for players.
cpSync(join(game, 'public/tutorial'), join(dist, 'tutorial'), { recursive: true });
const files = Object.fromEntries(readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile()).map(entry => {
    const path = join(entry.parentPath ?? entry.path, entry.name);
    return [path.slice(dist.length + 1), createHash('sha256').update(readFileSync(path)).digest('hex')];
  }).sort(([a], [b]) => a.localeCompare(b)));
const html = Object.keys(files).filter(path => path.endsWith('.html'));
if (html.length !== 1 || html[0] !== 'index.html') throw new Error('Unexpected public HTML entry: ' + html.join(', '));
writeFileSync(join(dist, 'release.json'), JSON.stringify({
  commit: git(['rev-parse', 'HEAD']),
  clean: git(['status', '--porcelain', '--untracked-files=normal']) === '',
  files,
}, null, 2) + '\n');
console.log('Public build verified: dist-public/index.html only; release.json records commit and file hashes.');
