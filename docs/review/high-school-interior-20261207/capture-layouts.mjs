import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const output = fileURLToPath(new URL('.', import.meta.url));
const gameRoot = fileURLToPath(new URL('../../../game/', import.meta.url));
const require = createRequire(path.join(gameRoot, 'package.json'));
const { createServer } = await import(pathToFileURL(require.resolve('vite')).href);
const { chromium } = require('playwright');
const server = await createServer({ root: gameRoot, server: { host: '127.0.0.1', port: 5541, strictPort: true, hmr: false, watch: null } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, executablePath: process.env.SLG_BROWSER_PATH || undefined,
    args: (process.env.SLG_BROWSER_ARGS || '').split(' ').filter(Boolean) });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto('http://127.0.0.1:5541/');
  const layouts = await page.evaluate(async () => {
    const { Renderer } = await import('/src/render/renderer.ts');
    const { createClassroom, createHighSchoolClassroom, createSchoolEntrance } = await import('/src/world/school-campus.ts');
    const { toRuntime } = await import('/src/world/runtime.ts');
    const { DEFAULT_APPEARANCE } = await import('/src/core/appearance.ts');
    const { feetAtTile } = await import('/src/core/coords.ts');
    const { unprojectWorld } = await import('/src/core/projection.ts');
    const { interiorProjectedBounds } = await import('/src/render/isometric-interior.ts');
    return [
      ['jh-classroom', createClassroom(), 'junior-high'],
      ['hs-classroom', createHighSchoolClassroom(), 'high-school'],
      ['jh-entrance', createSchoolEntrance('school', true), 'junior-high'],
      ['hs-entrance', createSchoolEntrance('high-school', true), 'high-school'],
    ].map(([name, definition, stage]) => {
      const area = toRuntime(definition), classroom = name.endsWith('classroom');
      const canvas = document.createElement('canvas');
      const renderer = new Renderer(canvas);
      renderer.resize(classroom ? 768 : 960, classroom ? 500 : 560, 1);
      renderer.lifeStage = stage;
      const bounds = interiorProjectedBounds(area);
      const center = classroom ? unprojectWorld(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
        : { x: 608, y: 128 };
      renderer.draw({ area, player: { ...feetAtTile(11, 9), facing: 'up' }, appearance: DEFAULT_APPEARANCE,
        moving: false, walkTime: 0, seated: classroom, hidePlayer: true, dialog: {}, instant: true,
        projection: 'isometric', camera: { centerX: center.x, centerY: center.y, zoom: 1 } }, 0);
      return { name, image: canvas.toDataURL('image/png') };
    });
  });
  await mkdir(output, { recursive: true });
  for (const { name, image } of layouts) {
    await writeFile(path.join(output, `${name}.png`), Buffer.from(image.split(',')[1], 'base64'));
    process.stdout.write(`Saved ${name}.png\n`);
  }
} finally {
  await browser?.close();
  await server.close();
}
