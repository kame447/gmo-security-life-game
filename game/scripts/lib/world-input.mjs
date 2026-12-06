import assert from 'node:assert/strict';

const directions = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const keys = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
const chords = { up: ['ArrowUp', 'ArrowRight'], right: ['ArrowDown', 'ArrowRight'],
  down: ['ArrowDown', 'ArrowLeft'], left: ['ArrowUp', 'ArrowLeft'] };
const vectors = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/** Tests plan routes in world tiles; actual keys/stick gestures still go through the game's UI and collision code. */
export async function startWorldDirection(page, directionOrKey, { touch = false, editor = false, cdp, inputProjection } = {}) {
  const direction = directions[directionOrKey] ?? directionOrKey;
  assert.ok(keys[direction], `Unknown world direction: ${directionOrKey}`);
  const isometric = inputProjection ? inputProjection === 'isometric' : await page.evaluate(editor => {
    const app = editor ? window.__worldEditor : window.__slg;
    // Use the rendered view: ordinary rooms and towns share one projection,
    // while placement editing may explicitly request an orthographic view.
    return app.renderer.stats.projection === 'isometric';
  }, editor);
  const activeKeys = isometric ? chords[direction] : [keys[direction]];
  if (!touch) {
    const pressed = [];
    try { for (const key of activeKeys) { await page.keyboard.down(key); pressed.push(key); } }
    catch (error) { for (const key of pressed.reverse()) await page.keyboard.up(key); throw error; }
    return async () => { for (const key of [...pressed].reverse()) await page.keyboard.up(key); };
  }

  const session = cdp ?? await page.context().newCDPSession(page);
  let touchPoints;
  if (editor) {
    touchPoints = [];
    for (const key of activeKeys) {
      const box = await page.locator(`[data-direction="${directions[key]}"]`).boundingBox();
      assert.ok(box, `Visible editor direction: ${key}`);
      touchPoints.push({ x: box.x + box.width / 2, y: box.y + box.height / 2, id: touchPoints.length + 1, radiusX: 2, radiusY: 2 });
    }
  } else {
    const stick = await page.locator('#touch-stick').boundingBox();
    assert.ok(stick, 'Visible touch stick');
    const [x, y] = vectors[direction], screen = isometric ? [x - y, (x + y) / 2] : [x, y];
    const radius = stick.width / 3, length = Math.hypot(...screen);
    touchPoints = [{ x: stick.x + stick.width / 2 + screen[0] / length * radius,
      y: stick.y + stick.height / 2 + screen[1] / length * radius, id: 1, radiusX: 2, radiusY: 2 }];
  }
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
  return async () => {
    try { await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    finally { if (!cdp) await session.detach(); }
  };
}

export async function withWorldDirection(page, direction, action, options) {
  const release = await startWorldDirection(page, direction, options);
  try { return await action(); } finally { await release(); }
}

export async function pressWorldDirection(page, direction, milliseconds, options) {
  return withWorldDirection(page, direction, () => page.waitForTimeout(milliseconds), options);
}
