import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve, dirname, join } from 'node:path';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const root = process.env.SLG_SOURCE_ROOT || resolve(here, '../../../../..');
const out = process.env.SLG_REVIEW_OUT || await mkdtemp(join(tmpdir(), 'gmo-special-gestures-'));
const { chromium } = await import(pathToFileURL(join(root, 'game/node_modules/playwright/index.mjs')));
const { createServer } = await import(pathToFileURL(join(root, 'game/node_modules/vite/dist/node/index.js')));
const server = process.env.SLG_URL ? undefined : await createServer({ root: join(root, 'game'),
  configFile: join(root, 'game/vite.config.ts'), server: { host: '127.0.0.1', port: 0, strictPort: false }, logLevel: 'warn' });
await server?.listen();
const base = process.env.SLG_URL || server.resolvedUrls.local[0].replace(/\/$/, '');
const browser = await chromium.launch({ headless: true,
  ...(process.env.SLG_BROWSER_PATH ? { executablePath: process.env.SLG_BROWSER_PATH } : {}), args: ['--no-sandbox'] });
const errors = [];
await mkdir(out, { recursive: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/special-gesture-review.html', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><title>Special gesture rendering review</title>' }));
  await page.goto(`${base}/special-gesture-review.html`);
  const captured = await page.evaluate(async () => {
    const [{ storyCutscene }, { DEFAULT_APPEARANCE }, { projectedPlayerSprite, projectedCharacterSprite }, { facingToHeading }] = await Promise.all([
      import('/src/scenes/library.ts'), import('/src/core/appearance.ts'),
      import('/src/render/people/isometric.ts'), import('/src/core/projection.ts'),
    ]);
    const cases = [];
    for (const variant of ['type-a', 'type-b']) {
      const appearance = { ...DEFAULT_APPEARANCE, silhouette: variant, hairStyle: variant === 'type-a' ? 'short' : 'bob' };
      // The vocational route retains the university stage ID (univStage spreads base).
      for (const [sceneId, stage] of [['class-lesson', 'junior-high'], ['high-school-lesson', 'high-school'], ['university-lecture', 'university'], ['vocational-lesson', 'university']]) {
        for (const frame of [0, 1]) cases.push({ key: `${sceneId}-${variant}-write-${frame}`, sceneId, stage, variant, appearance,
          shot: 1, progress: frame / 8, gesture: 'write', actors: ['player'], crop: { x: 68, y: 58, w: 76, h: 88 } });
      }
      for (const [label, shot, progress] of [['hold', 1, 0], ['release', 1, .125], ['arc', 1, .5], ['follow', 2, .25]]) {
        cases.push({ key: `basketball-${variant}-${label}`, sceneId: 'basketball', stage: 'junior-high', variant, appearance,
          shot, progress, gesture: shot === 1 ? 'shoot' : null, actors: ['player'], crop: { x: 86, y: 29, w: 89, h: 94 } });
      }
      for (const stroke of [0, 1]) cases.push({ key: `drawing-${variant}-stroke-${stroke}`, sceneId: 'drawing', stage: 'junior-high', variant, appearance,
        shot: 1, progress: stroke / 4, gesture: 'paint', actors: ['player', 'aoi'], crop: { x: 58, y: 25, w: 126, h: 112 } });
      for (const raised of [true, false]) cases.push({ key: `music-${variant}-${raised ? 'raised' : 'lowered'}`, sceneId: 'music', stage: 'junior-high', variant, appearance,
        shot: raised ? 1 : 2, progress: raised ? .2 : .5, gesture: raised ? ['trumpet', 'clarinet'] : null,
        actors: ['player', 'aoi'], crop: { x: 60, y: 30, w: 110, h: 103 } });
    }
    return cases.map(test => {
      const scene = storyCutscene(test.sceneId, test.appearance, test.stage);
      const canvas = document.createElement('canvas'); canvas.width = scene.size.width; canvas.height = scene.size.height;
      const c = canvas.getContext('2d'); c.imageSmoothingEnabled = false;
      // The same CutsceneShot.draw invoked by playCutscene; no scene or pose geometry copied here.
      scene.shots[test.shot].draw(c, test.progress);
      const full = document.createElement('canvas'); full.width = canvas.width * 4; full.height = canvas.height * 4;
      const f = full.getContext('2d'); f.imageSmoothingEnabled = false; f.drawImage(canvas, 0, 0, full.width, full.height);
      const zoom = document.createElement('canvas'); zoom.width = test.crop.w * 8; zoom.height = test.crop.h * 8;
      const z = zoom.getContext('2d'); z.imageSmoothingEnabled = false;
      z.drawImage(canvas, test.crop.x, test.crop.y, test.crop.w, test.crop.h, 0, 0, zoom.width, zoom.height);
      const anchors = [];
      const frame = Math.floor(test.progress * 8) % 4;
      if (test.gesture === 'write') anchors.push({ actor: 'player', heading: facingToHeading('up'),
        ...projectedPlayerSprite(test.appearance, { stage: test.stage, heading: facingToHeading('up'), action: 'seated', frame, gesture: 'write',
          seat: { offsetX: 0, offsetY: -6, height: 8 } }).anchors });
      if (test.gesture === 'shoot') anchors.push({ actor: 'player', heading: facingToHeading('right'),
        ...projectedPlayerSprite(test.appearance, { stage: 'junior-high', heading: facingToHeading('right'), action: 'idle', frame, gesture: 'shoot' }).anchors });
      if (test.gesture === 'paint') {
        anchors.push({ actor: 'player', heading: facingToHeading('up'), ...projectedPlayerSprite(test.appearance,
          { stage: test.stage, heading: facingToHeading('up'), action: 'idle', frame, gesture: 'paint' }).anchors });
        anchors.push({ actor: 'aoi', heading: facingToHeading('up'), ...projectedCharacterSprite('aoi',
          { actorId: 'aoi', stage: test.stage, heading: facingToHeading('up'), action: 'idle', frame, gesture: 'paint' }).anchors });
      }
      if (Array.isArray(test.gesture)) {
        anchors.push({ actor: 'player', heading: 'e', ...projectedPlayerSprite(test.appearance,
          { stage: test.stage, heading: 'e', action: 'idle', frame, gesture: 'trumpet' }).anchors });
        anchors.push({ actor: 'aoi', heading: 'ne', ...projectedCharacterSprite('aoi',
          { actorId: 'aoi', stage: test.stage, heading: 'ne', action: 'idle', frame, gesture: 'clarinet' }).anchors });
      }
      return { ...test, caption: scene.shots[test.shot].caption, full: full.toDataURL(), detail: zoom.toDataURL(), anchors };
    });
  });
  const records = [];
  for (const { full, detail, ...record } of captured) {
    const images = [];
    for (const [kind, url] of [['scene', full], ['detail', detail]]) {
      const file = `${record.key}-${kind}.png`, bytes = Buffer.from(url.split(',')[1], 'base64');
      await writeFile(join(out, file), bytes);
      images.push({ kind, file, sha256: createHash('sha256').update(bytes).digest('hex'), scale: kind === 'scene' ? 4 : 8 });
    }
    records.push({ ...record, images, visualStatus: 'pending' });
  }
  const sourceFiles = ['game/src/scenes/library.ts', 'game/src/scenes/isometric-art.ts', 'game/src/render/people/human.ts',
    'game/src/render/people/profiles.ts', 'game/src/render/furniture/isometric.ts'];
  const sourceHashes = {};
  for (const file of sourceFiles) sourceHashes[file] = createHash('sha256').update(await readFile(join(root, file))).digest('hex');
  await writeFile(join(out, 'manifest.json'), JSON.stringify({ sourceCommit: execFileSync('git', ['rev-parse', '--short=7', 'HEAD'],
    { cwd: root, encoding: 'utf8' }).trim(), sourceWorkingTreeChanges: execFileSync('git', ['status', '--porcelain', '--', ...sourceFiles],
    { cwd: root, encoding: 'utf8' }).trim().split('\n').filter(Boolean), sourceHashes, scenes: 4, capturedFrames: records.length,
    method: 'Production storyCutscene(...).shots[shot].draw in Chromium, exactly the renderer called by playCutscene. Full scenes at integer 4x and unchanged source-pixel detail crops at integer 8x, with interpolation disabled.',
    scope: 'Actual special gestures only: classroom write frames 0/1 for four classroom scenes (junior-high, high-school, university, vocational route with university stage ID) and A/B appearances; basketball hold/release/arc/follow; both paintbrush strokes; raised/lowered trumpet and clarinet. Not all-time video playback or all customizable appearance combinations.',
    pageErrors: errors, records }, null, 2) + '\n');
  if (errors.length) throw new Error(errors.join('\n'));
  console.log(JSON.stringify({ out, frames: records.length, images: records.length * 2, pageErrors: errors }));
} finally {
  await browser.close();
  await server?.close();
}
