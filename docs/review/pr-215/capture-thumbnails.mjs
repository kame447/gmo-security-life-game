// PR #215: capture the actual furniture catalogue without changing the layout.
import assert from 'node:assert/strict';
import path from 'node:path';
import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const { chromium } = createRequire(new URL('../../../game/package.json', import.meta.url))('playwright');
const base = process.env.SLG_URL ?? 'http://127.0.0.1:5173/';
const browser = await chromium.launch();
const results = [];
try {
  for (const [name, width, height, touch] of [
    ['desktop', 1280, 800, false],
    ['mobile', 390, 844, true],
  ]) {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch });
    try {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(new URL('world-editor.html', base).href);
      await page.waitForFunction(() => window.__worldEditor?.renderer.stats.chunksDrawn > 0);
      const before = await page.evaluate(() => JSON.stringify(window.__worldEditor.model.document));
      if (touch) {
        await page.locator('#zoom-out').tap();
        await page.locator('#zoom-out').tap();
      }
      await page.locator('#category').selectOption('table');
      const table = page.locator('[data-catalog-id="table-dining-long"]');
      await table.scrollIntoViewIfNeeded();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const thumbnail = await table.locator('canvas').evaluate(canvas => {
        const box = canvas.getBoundingClientRect();
        const image = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
        let left = canvas.width, right = -1, top = canvas.height, bottom = -1;
        for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
          const i = (y * canvas.width + x) * 4;
          if (image.data[i] === 216 && image.data[i + 1] === 179 && image.data[i + 2] === 132) continue;
          left = Math.min(left, x); right = Math.max(right, x);
          top = Math.min(top, y); bottom = Math.max(bottom, y);
        }
        return { width: canvas.width, height: canvas.height, ink: { left, right, top, bottom },
          visible: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight };
      });
      assert.equal(thumbnail.width, 48);
      assert.equal(thumbnail.height, 48);
      assert.ok(thumbnail.visible);
      assert.ok(thumbnail.ink.left > 0 && thumbnail.ink.right < 47, 'wide table has space on both sides');
      assert.ok(thumbnail.ink.top > 0 && thumbnail.ink.bottom < 47, 'the complete table fits vertically');
      assert.equal(await page.evaluate(() => JSON.stringify(window.__worldEditor.model.document)), before);
      assert.equal(await page.evaluate(() => window.__worldEditor.model.dirty), 0);
      assert.deepEqual(errors, []);
      await page.screenshot({ path: path.join(import.meta.dirname, name + '-furniture-thumbnails.png') });
      results.push({ viewport: name, width, height, thumbnail, layoutUnchanged: true });
    } finally {
      await context.close();
    }
  }
  await writeFile(path.join(import.meta.dirname, 'thumbnail-review.json'), JSON.stringify(results, null, 2) + '\n');
  console.log(JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
