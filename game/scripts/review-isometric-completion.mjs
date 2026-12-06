import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const base = process.env.SLG_URL ?? 'http://127.0.0.1:5173';
const out = resolve(process.env.SLG_REVIEW_OUT ?? '../docs/review/isometric-completion-20261207');
const only = process.env.SLG_REVIEW_ONLY;
const limit = Number(process.env.SLG_REVIEW_LIMIT ?? Infinity);
const selectedSheets = process.env.SLG_REVIEW_SHEETS ? new Set(process.env.SLG_REVIEW_SHEETS.split(',').map(Number)) : null;
await mkdir(resolve(out, 'people'), { recursive: true });
await mkdir(resolve(out, 'interiors'), { recursive: true });
const browser = await chromium.launch({ headless: true,
  ...(process.env.SLG_BROWSER_PATH ? { executablePath: process.env.SLG_BROWSER_PATH } : {}) });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const slug = value => value.replace(/[^a-z0-9-]/gi, '-');
const savePng = (file, data) => writeFile(resolve(out, file), Buffer.from(data.split(',')[1], 'base64'));
const escape = text => String(text).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

try {
  // A separate review renderer and separate canvases leave the running game's
  // player, story, collision grid and animation clocks untouched.
  await page.goto(base + '/?skipOpening=1', { waitUntil: 'networkidle' });
  const manifest = await page.evaluate(async () => {
    const { buildWorld } = await import('/src/world/index.ts');
    const { AmbientLife } = await import('/src/world/ambient-life.ts');
    const { STORY_EXPERIENCES } = await import('/src/story/experience/integration.ts');
    const { DEFAULT_APPEARANCE } = await import('/src/core/appearance.ts');
    const { characterProfile, playerProfile, hasAuthoredCharacter } = await import('/src/render/people/profiles.ts');
    const { PERSON_ACTIONS, PERSON_FRAME_COUNTS, PERSON_HEADINGS } = await import('/src/render/people/types.ts');
    const world = buildWorld(undefined, { includeHighSchoolPreview: true }), actors = [];
    const add = (source, areaId, actor, at) => actors.push({ source, areaId, actorId: actor.id,
      sprite: actor.sprite, name: actor.name ?? actor.id, eventKey: actor.eventKey, ...(at ? { at } : {}) });
    for (const area of world.areas.values()) {
      for (const actor of area.interactions.filter(actor => actor.kind === 'npc')) add('fixed', area.def.id, actor);
      if (area.def.kind !== 'outdoor') continue;
      const life = new AmbientLife(area, 123);
      for (const actor of life.journeys.walkers) add('journey', area.def.id, actor);
      for (const [index, actor] of life.walkers.entries()) add('ambient', area.def.id,
        { id: `ambient-${area.def.id}-${index}`, sprite: actor.route.sprite });
    }
    for (const placement of STORY_EXPERIENCES.placements) if (placement.interaction?.kind === 'npc') {
      add('experience', placement.areaId, placement.interaction, placement.at);
    }
    const missing = actors.filter(actor => !hasAuthoredCharacter(actor.sprite, actor.actorId));
    const stages = [undefined, 'junior-high', 'high-school', 'high-school-casual', 'university', 'work', 'later-working', 'later'];
    const sheets = [], grouped = new Map();
    for (const actor of actors) for (const stage of stages) {
      const profile = actor.sprite === 'cat' ? { identity: 'town-cat', label: '猫' } : characterProfile(actor.sprite, { ...actor, stage });
      const { label, ...design } = profile;
      const key = JSON.stringify(design);
      let sheet = grouped.get(key);
      if (!sheet) {
        sheet = { kind: actor.sprite === 'cat' ? 'cat' : 'npc', profile, actor, stage,
          stages: [], placements: [], actions: actor.sprite === 'cat' ? ['idle', 'walk', 'run'] : [...PERSON_ACTIONS] };
        sheets.push(sheet); grouped.set(key, sheet);
      }
      if (!sheet.stages.includes(stage ?? 'prologue')) sheet.stages.push(stage ?? 'prologue');
      if (!sheet.placements.some(p => p.actorId === actor.actorId && p.areaId === actor.areaId && p.source === actor.source)) sheet.placements.push(actor);
    }
    for (const appearance of [DEFAULT_APPEARANCE, { ...DEFAULT_APPEARANCE, silhouette: 'type-b', hairStyle: 'bob' }]) {
      for (const stage of stages) sheets.push({ kind: 'player', profile: playerProfile(appearance, stage), appearance, stage,
        stages: [stage ?? 'prologue'], placements: [], actions: [...PERSON_ACTIONS] });
    }
    sheets.push({ kind: 'dog', profile: { identity: 'town-dog', label: '散歩の犬' }, stages: [], placements: [], actions: ['idle', 'walk', 'run', 'dog-walk'] });
    const rooms = [...world.areas.values()].filter(area => area.def.kind === 'indoor').map(area => ({
      id: area.def.id, name: area.def.name, width: area.width, height: area.height,
      portals: area.def.portals, objects: area.objects.map(o => ({ id: o.id, kind: o.kind, x: o.x, y: o.y, w: o.w, h: o.h, facing: o.facing })),
      actors: area.interactions.filter(actor => actor.kind === 'npc').map(actor => ({ id: actor.id, sprite: actor.sprite, x: actor.x, y: actor.y })),
    }));
    return { actors, missing, sheets, rooms, headings: PERSON_HEADINGS, frameCounts: PERSON_FRAME_COUNTS };
  });
  assert.deepEqual(manifest.missing, [], 'Every placement has an authored person');
  const previous = await readFile(resolve(out, 'manifest.json'), 'utf8').then(JSON.parse).catch(() => null);
  if (previous) {
    for (const [index, sheet] of manifest.sheets.entries()) {
      const old = previous.sheets[index];
      if (old?.profile.identity === sheet.profile.identity && old.stage === sheet.stage) {
        for (const key of ['file', 'frameCount', 'frameBounds']) if (old[key] !== undefined) sheet[key] = old[key];
      }
    }
    for (const room of manifest.rooms) {
      const old = previous.rooms.find(item => item.id === room.id);
      if (old?.file) { room.file = old.file; room.render = old.render; }
    }
  }
  const review = [];
  if (only !== 'interiors') for (const [index, sheet] of manifest.sheets.slice(0, limit).entries()) {
    if (selectedSheets && !selectedSheets.has(index + 1)) continue;
    const file = `people/${String(index + 1).padStart(3, '0')}-${slug(sheet.profile.identity)}-${slug(sheet.stage ?? 'prologue')}.png`;
    const data = await page.evaluate(async ({ sheet, headings, frameCounts }) => {
      const { projectedPlayerSprite, projectedCharacterSprite, projectedDogSprite } = await import('/src/render/people/isometric.ts');
      const rows = sheet.actions.flatMap(action => Array.from({ length: frameCounts[action] }, (_, frame) => ({ action, frame })));
      const samples = rows.flatMap(item => headings.map(heading => {
        const pose = { ...item, heading, stage: sheet.stage, actorId: sheet.actor?.actorId, areaId: sheet.actor?.areaId };
        const sprite = sheet.kind === 'player' ? projectedPlayerSprite(sheet.appearance, pose)
          : sheet.kind === 'dog' ? projectedDogSprite(pose) : projectedCharacterSprite(sheet.actor.sprite, pose);
        return { pose, sprite };
      }));
      const left = Math.min(...samples.map(s => s.sprite.ox)), top = Math.min(...samples.map(s => s.sprite.oy));
      const right = Math.max(...samples.map(s => s.sprite.ox + s.sprite.canvas.width));
      const bottom = Math.max(...samples.map(s => s.sprite.oy + s.sprite.canvas.height));
      const cellW = Math.max(94, (right - left) * 2 + 24), cellH = (bottom - top) * 2 + 24, labelW = 106, header = 88;
      const canvas = document.createElement('canvas'); canvas.width = labelW + headings.length * cellW; canvas.height = header + rows.length * cellH + 12;
      const c = canvas.getContext('2d'); c.imageSmoothingEnabled = false;
      c.fillStyle = '#f1eee5'; c.fillRect(0, 0, canvas.width, canvas.height);
      c.fillStyle = '#24363b'; c.font = '16px sans-serif'; c.fillText(sheet.profile.label + ' / ' + sheet.profile.identity, 12, 22);
      c.font = '12px sans-serif'; c.fillText(sheet.stages.join(' / '), 12, 43);
      c.fillText(sheet.placements.length + ' placements; exact production sprite API; 2× native pixels', 12, 61);
      headings.forEach((heading, column) => c.fillText(heading.toUpperCase(), labelW + column * cellW + 38, 80));
      const frames = [];
      for (const [row, item] of rows.entries()) for (const [column, heading] of headings.entries()) {
        const x = labelW + column * cellW, y = header + row * cellH;
        c.fillStyle = (row + column) % 2 ? '#e3e8e4' : '#d8e1dc'; c.fillRect(x, y, cellW - 2, cellH - 2);
        const { pose, sprite } = samples[row * headings.length + column];
        const footX = x + 12 - left * 2, footY = y + 12 - top * 2;
        c.strokeStyle = '#aebbb1'; c.beginPath(); c.moveTo(x + 5, footY); c.lineTo(x + cellW - 7, footY); c.stroke();
        c.drawImage(sprite.canvas, footX + sprite.ox * 2, footY + sprite.oy * 2, sprite.canvas.width * 2, sprite.canvas.height * 2);
        if (column === 0) { c.fillStyle = '#24363b'; c.fillText(item.action + ' ' + item.frame, 8, y + 49); }
        frames.push({ ...pose, identity: sprite.identity, width: sprite.canvas.width, height: sprite.canvas.height,
          ox: sprite.ox, oy: sprite.oy, anchors: sprite.anchors });
      }
      return { png: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height, frames };
    }, { sheet, headings: manifest.headings, frameCounts: manifest.frameCounts });
    await savePng(file, data.png);
    sheet.file = file; sheet.frameCount = data.frames.length;
    sheet.frameBounds = { width: data.width, height: data.height, allFrames: data.frames.length };
    if (index % 20 === 0) console.log(`PEOPLE ${index + 1}/${manifest.sheets.length} ${file}`);
  }
  if (only !== 'people') for (const [index, room] of manifest.rooms.slice(0, limit).entries()) {
    const file = `interiors/${String(index + 1).padStart(3, '0')}-${slug(room.id)}.png`;
    const data = await page.evaluate(async areaId => {
      const { buildWorld } = await import('/src/world/index.ts');
      const { DEFAULT_APPEARANCE } = await import('/src/core/appearance.ts');
      const { Renderer } = await import('/src/render/renderer.ts');
      const { interiorProjectedBounds } = await import('/src/render/isometric-interior.ts');
      const { unprojectWorld } = await import('/src/core/projection.ts');
      const area = buildWorld(undefined, { includeHighSchoolPreview: true }).areas.get(areaId), bounds = interiorProjectedBounds(area);
      const canvas = document.createElement('canvas'), zoom = 2, margin = 16;
      const width = Math.ceil(bounds.width + margin * 2) * zoom, height = Math.ceil(bounds.height + margin * 2) * zoom;
      canvas.style.width = width + 'px'; canvas.style.height = height + 'px';
      const renderer = new Renderer(canvas); renderer.resize(width, height, 1);
      const center = unprojectWorld(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
      renderer.draw({ area, player: { x: 0, y: 0, facing: 'down' }, appearance: DEFAULT_APPEARANCE,
        moving: false, walkTime: 0, dialog: {}, hidePlayer: true, instant: true, projection: 'isometric',
        camera: { centerX: center.x, centerY: center.y, zoom } }, 0);
      return { png: canvas.toDataURL('image/png'), bounds, stats: { projection: renderer.stats.projection, indoor: renderer.stats.indoor,
        sprites: renderer.stats.spritesDrawn, chunks: renderer.stats.chunksDrawn }, width: canvas.width, height: canvas.height };
    }, room.id);
    assert.equal(data.stats.projection, 'isometric');
    await savePng(file, data.png); room.file = file; room.render = { ...data, png: undefined };
    console.log(`ROOM ${index + 1}/${manifest.rooms.length} ${room.id}`);
  }
  for (const sheet of manifest.sheets.filter(sheet => sheet.file)) review.push({ file: sheet.file, category: 'person',
    identity: sheet.profile.identity, status: 'pending', notes: '' });
  for (const room of manifest.rooms.filter(room => room.file)) review.push({ file: room.file, category: 'interior',
    areaId: room.id, status: 'pending', notes: '' });
  await writeFile(resolve(out, 'manifest.json'), JSON.stringify(manifest, null, 2));
  await writeFile(resolve(out, 'review-pending.json'), JSON.stringify(review, null, 2));
  const rows = [...manifest.sheets.filter(sheet => sheet.file).map(sheet => ({ file: sheet.file, title: sheet.profile.identity,
    detail: `${sheet.stages.join(', ')} / ${sheet.frameCount} frames / ${sheet.placements.length} placements` })),
  ...manifest.rooms.filter(room => room.file).map(room => ({ file: room.file, title: room.name, detail: `${room.id} / ${room.width}×${room.height}` }))];
  await writeFile(resolve(out, 'index.html'), `<!doctype html><html lang="ja"><meta charset="utf-8"><title>人物・屋内の全件確認</title>
<style>body{font:16px sans-serif;margin:24px;background:#f4f1e9;color:#273539}a{color:#166c66}section{margin:32px 0}img{max-width:100%;height:auto;image-rendering:pixelated;border:1px solid #b0b9b0}details{margin:8px 0}summary{cursor:pointer;padding:12px;border-bottom:1px solid #ccd3ca}p{line-height:1.6}</style>
<h1>人物・屋内の全件確認</h1><p>実ゲームの描画関数から生成した画像です。生成したことと、目視レビュー済みであることは区別し、review-pending.json とレビュー記録で管理します。</p>
<p>${manifest.actors.length}配置 / ${new Set(manifest.sheets.map(sheet => sheet.profile.identity)).size}人物・動物ID / ${manifest.rooms.length}屋内。各人物画像は全8方向・各動作の全コマを並べています。静止配置の移動ポーズも描画互換の確認用に含みます。</p>
${rows.map(row => `<details><summary>${escape(row.title)} — ${escape(row.detail)}</summary><p><a href="${escape(row.file)}">画像を原寸で開く</a></p><img loading="lazy" src="${escape(row.file)}" alt="${escape(row.title)}"></details>`).join('\n')}</html>`);
  console.log(JSON.stringify({ actors: manifest.actors.length, sheets: manifest.sheets.length, rooms: manifest.rooms.length, out }));
} finally { await browser.close(); }
