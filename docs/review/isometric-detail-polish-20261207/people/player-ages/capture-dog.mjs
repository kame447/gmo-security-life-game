import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve, dirname, join } from 'node:path';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const root = process.env.SLG_SOURCE_ROOT || resolve(here, '../../../../..');
const out = process.env.SLG_REVIEW_OUT || await mkdtemp(join(tmpdir(), 'gmo-dog-review-'));
await mkdir(out, { recursive: true });
const sourceCommit = execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const { chromium } = await import(pathToFileURL(join(root, 'game/node_modules/playwright/index.mjs')));
const browser = await chromium.launch({ headless: true, executablePath: process.env.SLG_BROWSER_PATH, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
  await page.goto(`${process.env.SLG_URL}/?review=1&townReview=main`, { waitUntil: 'networkidle' });
  const result = await page.evaluate(async (sourceCommit) => {
    const [{ projectedTraffic }, { projectWorld, screenVectorToWorld }, { buildWorld }, { AmbientLife }, { Renderer }, { DEFAULT_APPEARANCE }] = await Promise.all([
      import('/src/render/isometric-traffic.ts'), import('/src/core/projection.ts'), import('/src/world/index.ts'),
      import('/src/world/ambient-life.ts'), import('/src/render/renderer.ts'), import('/src/core/appearance.ts'),
    ]);
    const headings = ['s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw'];
    const vectors = { s: [0, 1], se: [1, 1], e: [1, 0], ne: [1, -1], n: [0, -1], nw: [-1, -1], w: [-1, 0], sw: [-1, 1] };
    const area = buildWorld().areas.get('town-main');
    const live = new AmbientLife(area, 123);
    const original = live.walkers.find(walker => walker.route.dog);
    if (!original) throw new Error('No actual ambient dog walker is placed in town-main.');
    const canvas = document.createElement('canvas');
    canvas.width = 1600; canvas.height = 1150;
    const c = canvas.getContext('2d'); c.imageSmoothingEnabled = false;
    c.fillStyle = '#f4f1e7'; c.fillRect(0, 0, canvas.width, canvas.height);
    c.fillStyle = '#263d37'; c.font = '14px sans-serif';
    c.fillText(`Actual projectedTraffic dog walker + leash + dog | all 8 headings x idle / 4 walking frames | native pixels 4x | source ${sourceCommit}`, 10, 21);
    const records = [];
    for (let row = 0; row < 5; row++) for (let column = 0; column < headings.length; column++) {
      const heading = headings[column], [dx, dy] = vectors[heading];
      const moving = row > 0, frame = moving ? row - 1 : 0;
      const walker = { ...original, x: 0, y: 0, frame: moving ? 1 : 0, walkTime: (frame + .01) * .12, facingVector: screenVectorToWorld(dx, dy) };
      const items = projectedTraffic({ signalLanes: [], cars: [], walkers: [walker] }, { areaId: 'town-main', stage: 'junior-high' });
      const left = column * 200, top = 50 + row * 220;
      c.fillStyle = (row + column) % 2 ? '#dfe7dc' : '#e8ebdf'; c.fillRect(left + 2, top, 196, 216);
      c.fillStyle = '#263d37'; c.fillText(`${heading} / ${moving ? `walk ${frame}` : 'idle'}`, left + 10, top + 20);
      c.save(); c.translate(left + 64, top + 164); c.scale(4, 4);
      for (const item of [...items].sort((a, b) => a.depth - b.depth)) {
        const point = projectWorld(item.worldX, item.worldY);
        c.drawImage(item.sprite.canvas, Math.round(point.x + item.sprite.ox), Math.round(point.y + item.sprite.oy));
      }
      c.restore();
      const [person, leash, dog] = items;
      records.push({ heading, action: moving ? 'dog-walk' : 'idle', frame, identity: person.sprite.identity,
        hands: [person.sprite.anchors.leftHand, person.sprite.anchors.rightHand], collar: dog.sprite.anchors.collar,
        dogWorldOffset: { x: dog.worldX - person.worldX, y: dog.worldY - person.worldY },
        leashBounds: { x: leash.sprite.ox, y: leash.sprite.oy, w: leash.sprite.canvas.width, h: leash.sprite.canvas.height } });
    }
    const scenes = [];
    for (const heading of ['se', 'nw']) {
      const [dx, dy] = vectors[heading];
      original.x = 52 * 16 + 8; original.y = 37 * 16 + 8;
      original.frame = 1; original.walkTime = .121;
      original.facingVector = screenVectorToWorld(dx, dy);
      const scene = document.createElement('canvas'), renderer = new Renderer(scene);
      renderer.resize(1000, 650, 1); renderer.lifeStage = 'junior-high';
      renderer.draw({ area, player: { x: original.x, y: original.y, facing: 'down' }, appearance: DEFAULT_APPEARANCE,
        ambientLife: live, moving: false, walkTime: 0, dialog: {}, hidePlayer: true, instant: true, projection: 'isometric',
        camera: { centerX: original.x + 8, centerY: original.y - 8, zoom: 5 } }, 0);
      scenes.push({ file: `dog-scene-${heading}.png`, png: scene.toDataURL(), heading });
    }
    return { sheet: canvas.toDataURL(), records, scenes };
  }, sourceCommit);
  const images = [{ file: 'dog-all-frames.png', png: result.sheet }, ...result.scenes];
  const evidence = [];
  for (const image of images) {
    const bytes = Buffer.from(image.png.split(',')[1], 'base64');
    await writeFile(join(out, image.file), bytes);
    evidence.push({ file: image.file, sha256: createHash('sha256').update(bytes).digest('hex') });
  }
  const sourceHashes = {};
  for (const source of ['human.ts', 'animals.ts']) sourceHashes[source] = createHash('sha256').update(await readFile(join(root, 'game/src/render/people', source))).digest('hex');
  sourceHashes['isometric-traffic.ts'] = createHash('sha256').update(await readFile(join(root, 'game/src/render/isometric-traffic.ts'))).digest('hex');
  await writeFile(join(out, 'dog-capture.json'), JSON.stringify({ sourceCommit, sourceHashes,
    method: 'Actual production projectedTraffic, including leashSprite and projectedDogSprite, rendered in Chromium. All eight headings x idle and four gait frames. Two representative town scenes use the actual Renderer and AmbientLife with controlled pose and camera.',
    scope: 'Pose-controlled render inspection. This capture does not claim full route timing or collision play-through.',
    pageErrors: errors, images: evidence, records: result.records, visualReview: 'pending' }, null, 2) + '\n');
  console.log(JSON.stringify({ out, sourceCommit, composites: result.records.length, scenes: result.scenes.length, pageErrors: errors }));
} finally {
  await browser.close();
}
