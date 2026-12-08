import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const game = fileURLToPath(new URL('../', import.meta.url));
const git = args => execFileSync('git', args, { cwd: game, encoding: 'utf8' }).trim();
const project = process.argv[2];
if (!project) throw new Error('Usage: npm run deploy:public -- <project-id>');
if (git(['status', '--porcelain', '--untracked-files=normal'])) throw new Error('Deploy from a clean worktree.');
const head = git(['rev-parse', 'HEAD']);
const latestMain = () => git(['ls-remote', 'origin', 'refs/heads/main']).split(/\s+/)[0];
if (head !== latestMain()) throw new Error('Deploy only the current origin/main.');
execFileSync('npm', ['run', 'build:public'], { cwd: game, stdio: 'inherit' });
execFileSync('npm', ['run', 'test:public'], { cwd: game, stdio: 'inherit' });
const manifest = JSON.parse(readFileSync(join(game, 'dist-public/release.json'), 'utf8'));
if (!manifest.clean || manifest.commit !== head || head !== latestMain()) {
  throw new Error('Source changed during build; rebuild from current origin/main.');
}
execFileSync('lolipop', ['deploy', '--project', project, '--dir', join(game, 'dist-public')], { cwd: game, stdio: 'inherit' });
