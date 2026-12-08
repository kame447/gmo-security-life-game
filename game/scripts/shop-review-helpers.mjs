import assert from 'node:assert/strict';

export const baseUrl = process.env.SLG_URL || 'http://127.0.0.1:5182';
const target = new URL(baseUrl);
assert.ok(['http:', 'https:'].includes(target.protocol) && ['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname), 'Use a loopback server');
export const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'portrait', width: 390, height: 844 },
  { name: 'landscape', width: 844, height: 390 },
];
export const position = page => page.evaluate(() => ({ ...window.__slg.game.player }));
export const assets = page => page.evaluate(() => window.__slg.game.assets.snapshot());
export const phase = page => page.locator('#shop-panel').getAttribute('data-phase');
export function shopUrl(review = false) {
  const url = new URL(baseUrl); url.searchParams.delete('shop'); url.searchParams.set('skipOpening', '1');
  if (review) { url.searchParams.set('review', '1'); url.searchParams.set('shopReview', '1'); }
  else { url.searchParams.delete('review'); url.searchParams.delete('shopReview'); }
  return url.href;
}
export async function ready(page) {
  await page.waitForFunction(() => !!window.__slg?.game && !window.__slg.renderer.stats.fading);
}
/** Observe after the whole pointer gesture and its next paint; never suppress or alter events. */
export const afterPointer = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
export async function closeShop(page) {
  for (let step = 0; step < 2 && await page.locator('#shop-panel').isVisible(); step++) await page.keyboard.press('Escape');
  await page.locator('#shop-panel').waitFor({ state: 'hidden' });
}
/** Browser-only public-API setup at the existing indoor clerk; maps/NPCs are untouched. */
export async function seed(page, moneyYen = 2480, atLimit = false) {
  await closeShop(page);
  await page.evaluate(async ({ moneyYen, atLimit }) => {
    const { prepareShopReview } = await import('/src/app/shop-review.ts');
    const game = window.__slg.game;
    if (!prepareShopReview(game)) throw new Error('Existing indoor clerk unavailable');
    if (!game.assets.changeMoney(moneyYen - game.assets.moneyYen).ok) throw new Error('Cannot prepare trial funds');
    if (atLimit && !game.assets.addItem('bottled-water', 20 - game.assets.quantity('bottled-water')).ok) throw new Error('Cannot prepare item limit');
  }, { moneyYen, atLimit });
  await page.locator('#view').focus();
}
export async function openClerk(page, touch = false) {
  const before = await position(page), initial = await assets(page);
  if (touch) { await page.locator('#touch button[data-act]').tap(); await afterPointer(page); }
  else await page.keyboard.press('KeyZ');
  await page.locator('#shop-panel[data-phase="catalog"]').waitFor({ state: 'visible' });
  assert.equal(await phase(page), 'catalog', 'Opening touch cannot also select/review a product');
  assert.deepEqual(await position(page), before, 'One talk action opens without movement');
  assert.deepEqual(await assets(page), initial, 'Opening never buys anything');
  assert.equal(await page.evaluate(() => window.__slg.game.dialog), null);
  assert.equal(await page.locator('#dialog').isVisible(), false);
  assert.equal(await page.locator('#shop-start, #shop-next, #shop-quit, #shop-review, #shop-close').count(), 0, 'No initial buy/advance screen or extra buttons');
  assert.equal(await page.locator('.shop-product.is-selected').count(), 0, 'No row is selected on opening');
  assert.equal(await page.locator('#shop-panel').evaluate(panel => panel === document.activeElement), true, 'The dialog receives focus');
  for (const selector of ['#shop-conversation', '#shop-line', '#shop-products', '#shop-money']) {
    assert.equal(await page.locator(selector).isVisible(), true, `${selector} is immediately visible`);
  }
  // The clerk's greeting stands alone first. Descriptions require a product selection.
  for (const selector of ['#shop-description', '#shop-icon', '#shop-result', '#shop-checkout']) {
    assert.equal(await page.locator(selector).isVisible(), false, `${selector} does not share the bar with the greeting`);
  }
}
export async function tabTo(page, id) {
  for (let step = 0; step < 20; step++) {
    if (await page.evaluate(id => document.activeElement?.id === id, id)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Tab cannot reach ${id}`);
}

/** Measure actual painted boxes and hit targets; no scroll/DOM/CSS overrides. */
export async function assertFits(page) {
  await afterPointer(page); // the renderer camera is only valid after a painted frame
  const result = await page.evaluate(async () => {
    const { interiorProjectedBounds } = await import('/src/render/isometric-interior.ts');
    const root = document.querySelector('#shop-panel');
    const box = element => {
      const r = element.getBoundingClientRect();
      return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    };
    const visible = element => element.getClientRects().length > 0;
    const items = [...root.querySelectorAll('button, h2, h3, #shop-money, #shop-description, #shop-line, #shop-result, #shop-notice, #shop-total, #shop-after')]
      .filter(visible).map(element => ({ id: element.id || element.textContent, ...box(element) }));
    const regions = ['.shop-wallet', '.shop-list', '#shop-conversation']
      .map(selector => root.querySelector(selector)).filter(visible).map(element => ({ id: element.id || element.classList[1], ...box(element) }));
    // The drawn room on screen, from the renderer camera and scale.
    const canvas = document.querySelector('#view'), view = canvas.getBoundingClientRect(), renderer = window.__slg.renderer,
      stats = renderer.stats, area = window.__slg.game.area;
    const unit = stats.zoom * view.width / canvas.width;
    // Include upright wall/furniture headroom in the same projected room bounds
    // used by the camera. These are already projected pixels, not world tiles.
    const bounds = interiorProjectedBounds(area);
    const room = { x: view.x + (bounds.x - stats.camX) * unit, y: view.y + (bounds.y - stats.camY) * unit,
      width: bounds.width * unit, height: bounds.height * unit };
    const hits = [...root.querySelectorAll('button')].filter(element => visible(element) && !element.disabled).map(element => {
      const r = element.getBoundingClientRect();
      const points = [[r.x + r.width / 2, r.y + r.height / 2], [r.x + 4, r.y + 4], [r.right - 4, r.y + 4],
        [r.x + 4, r.bottom - 4], [r.right - 4, r.bottom - 4]];
      return { id: element.id || element.textContent, width: r.width, height: r.height, row: element.classList.contains('shop-product'),
        onTop: points.every(([x, y]) => { const top = document.elementFromPoint(x, y); return top === element || element.contains(top); }) };
    });
    return { width: innerWidth, height: innerHeight, phase: root.dataset.phase, projection: stats.projection,
      panel: box(root), items, regions, hits, room, unit, playfield: box(canvas),
      stage: box(root.querySelector('.shop-stage')), touch: navigator.maxTouchPoints > 0, fontPx: parseFloat(getComputedStyle(root).fontSize),
      overflow: document.documentElement.scrollWidth > innerWidth };
  });
  assert.equal(result.projection, 'isometric', 'The live shop follows the shared indoor projection');
  assert.equal(result.overflow, false);
  assert.equal(result.regions.length, 3, 'Wallet, product list and bar are three separate boxes');
  // The indoor canvas reserves space for the hotbar. Only its visible room, inset by 8px, is available to the shop.
  const { room, stage, playfield } = result;
  const available = { x: playfield.x + 8, y: playfield.y + 8, right: playfield.right - 8, bottom: playfield.bottom - 8 };
  const visibleRoom = { x: Math.max(room.x, available.x), y: Math.max(room.y, available.y),
    right: Math.min(room.x + room.width, available.right), bottom: Math.min(room.y + room.height, available.bottom) };
  const visibleWidth = visibleRoom.right - visibleRoom.x, visibleHeight = visibleRoom.bottom - visibleRoom.y;
  const frameWidth = Math.min(playfield.width - 16, Math.max(392, visibleWidth));
  const minimumHeight = frameWidth < 420 ? 330 : 320;
  const frameHeight = Math.min(playfield.height - 16, Math.max(minimumHeight, visibleHeight));
  assert.ok(stage.x >= available.x - 1 && stage.y >= available.y - 1 && stage.right <= available.right + 1 && stage.bottom <= available.bottom + 1,
    `The layout frame stays inside the playfield: ${JSON.stringify({ stage, playfield })}`);
  assert.ok(Math.abs(stage.width - frameWidth) <= 1 && Math.abs(stage.height - frameHeight) <= 1,
    `The visible room grows only to the usable minimum, capped by the playfield: ${JSON.stringify({ stage, frameWidth, frameHeight })}`);
  for (const region of result.regions) {
    assert.ok(region.x >= stage.x - 1 && region.y >= stage.y - 1 && region.right <= stage.right + 1 && region.bottom <= stage.bottom + 1, `Box stays in the layout frame: ${JSON.stringify(region)}`);
  }
  if (visibleWidth >= 392) assert.ok(Math.abs(stage.x - visibleRoom.x) <= 1,
    `The layout frame follows the visible room horizontally: ${JSON.stringify({ visibleRoom, stage })}`);
  if (visibleHeight >= minimumHeight) assert.ok(Math.abs(stage.y - visibleRoom.y) <= 1,
    `The layout frame follows the visible room vertically: ${JSON.stringify({ visibleRoom, stage })}`);
  if (room.width >= 392 && room.height >= 320) {
    // 文字はゲームの 1 ドットの 7 倍以上。PC の広い画面では読みやすさのため、さらに 21px（3 倍 × 7）まで大きくする。
    assert.ok(result.fontPx >= Math.max(13, result.unit * 7) - .01 && result.fontPx <= Math.max(21, result.unit * 7) + .01,
      `Type follows the game pixel scale: ${JSON.stringify({ font: result.fontPx, unit: result.unit })}`);
  }
  for (const item of [...result.regions, ...result.items]) {
    assert.ok(item.x >= 0 && item.y >= 0 && item.right <= result.width + 1 && item.bottom <= result.height + 1,
      `Visible information/control fits: ${JSON.stringify(item)}`);
  }
  for (let i = 0; i < result.regions.length; i++) for (let j = i + 1; j < result.regions.length; j++) {
    const a = result.regions[i], b = result.regions[j];
    assert.ok(Math.min(a.right, b.right) - Math.max(a.x, b.x) <= 1 || Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y) <= 1,
      `Wallet/product list/bar do not overlap: ${JSON.stringify({ a, b })}`);
  }
  for (const hit of result.hits) {
    // Touch screens keep every target at 44px; with a mouse only the list rows are drawn tighter.
    assert.ok(hit.width >= 44 && (hit.height >= 44 || (!result.touch && hit.row && hit.height >= 24)), `Touch target is at least 44px: ${JSON.stringify(hit)}`);
    assert.equal(hit.onTop, true, `Button center and corners remain exposed: ${JSON.stringify(hit)}`);
  }
  // Check both the head/ground anchors and the painted soles. A sprite can
  // extend below its ground anchor, so that point alone misses clipped toes.
  const actors = await page.evaluate(async () => {
    const { feetAtTile } = await import('/src/core/coords.ts');
    const { projectWorld, facingToHeading, worldVectorToHeading } = await import('/src/core/projection.ts');
    const { projectedPlayerSprite, projectedCharacterSprite } = await import('/src/render/people/isometric.ts');
    const game = window.__slg.game, renderer = window.__slg.renderer, canvas = document.querySelector('#view'), view = canvas.getBoundingClientRect();
    const unitX = renderer.stats.zoom * view.width / canvas.width, unitY = renderer.stats.zoom * view.height / canvas.height;
    const at = (feet, sprite) => {
      // IsometricRenderer.placement rounds the projected ground position before drawing.
      const point = projectWorld(feet.x, feet.y), x = view.x + (Math.round(point.x) - renderer.stats.camX) * unitX,
        y = view.y + (Math.round(point.y) - renderer.stats.camY) * unitY;
      const { width, height } = sprite.canvas, data = sprite.canvas.getContext('2d').getImageData(0, 0, width, height).data;
      const opaque = [];
      for (let py = 0; py < height; py++) for (let px = 0; px < width; px++) {
        if (data[(py * width + px) * 4 + 3] === 255) opaque.push({ x: px, y: py });
      }
      if (!opaque.length) throw new Error('The actor sprite must contain painted pixels');
      const lowest = Math.max(...opaque.map(pixel => pixel.y));
      const footPixels = opaque.filter(pixel => pixel.y >= lowest - 2).map(pixel => {
        const left = x + (sprite.ox + pixel.x) * unitX, top = y + (sprite.oy + pixel.y) * unitY;
        return { x: left, y: top, right: left + unitX, bottom: top + unitY };
      });
      return { points: [{ x, y }, { x: x + (sprite.ox + width / 2) * unitX, y: y + (sprite.oy + 1) * unitY }], footPixels };
    };
    const clerk = game.facingInteraction(), tile = game.world.areas.get(game.player.areaId).interactions.find(item => item.eventKey === clerk?.eventKey);
    const vector = game.visualFacingVector ?? game.facingVector;
    const heading = vector ? worldVectorToHeading(vector.x, vector.y, facingToHeading(game.player.facing)) : facingToHeading(game.player.facing);
    const pose = { action: 'idle', frame: 0, stage: renderer.lifeStage, areaId: game.area.def.id };
    return { player: at(game.player, projectedPlayerSprite(game.appearance, { ...pose, heading, actorId: 'player' })),
      clerk: tile && at(feetAtTile(tile.x, tile.y), projectedCharacterSprite(tile.sprite,
        { ...pose, heading: facingToHeading(tile.facing ?? 'down'), actorId: tile.id })) };
  });
  for (const [who, actor] of Object.entries(actors)) {
    assert.ok(actor, `The ${who} exists in the rendered shop`);
    for (const point of actor.points) for (const box of result.regions) {
      const covered = point.x >= box.x && point.x <= box.right && point.y >= box.y && point.y <= box.bottom;
      assert.equal(covered, false, `The ${who} is not hidden behind ${box.id}: ${JSON.stringify({ point, box })}`);
    }
    for (const pixel of actor.footPixels) for (const box of result.regions) {
      const covered = pixel.x < box.right && pixel.right > box.x && pixel.y < box.bottom && pixel.bottom > box.y;
      assert.equal(covered, false, `The ${who}'s painted feet are not clipped by ${box.id}: ${JSON.stringify({ pixel, box })}`);
    }
  }
  // Implementation guard for this revision, not a user-approved size specification.
  const area = result.regions.reduce((sum, box) => sum + box.width * box.height, 0) / (result.width * result.height);
  assert.ok(area <= (result.phase === 'confirm' ? .75 : .60), `The room remains visible: ${JSON.stringify({ area })}`);
  return result;
}
export function observe(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  return errors;
}
export async function restrictNetwork(context) {
  const blocked = [], downloads = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === target.origin || url.protocol === 'data:') return route.continue();
    blocked.push(url.origin); return route.abort();
  });
  await context.routeWebSocket('**', socket => {
    if (new URL(socket.url()).origin === target.origin.replace(/^http/, 'ws')) socket.connectToServer();
    else { blocked.push(new URL(socket.url()).origin); void socket.close(); }
  });
  context.on('page', page => page.on('download', download => { downloads.push(download.suggestedFilename()); void download.cancel(); }));
  return { blocked, downloads };
}
