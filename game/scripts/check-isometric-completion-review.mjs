import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = resolve(process.env.SLG_REVIEW_OUT ?? fileURLToPath(new URL('../../docs/review/isometric-completion-20261207', import.meta.url)));
const json = name => readFile(resolve(directory, name), 'utf8').then(JSON.parse);
const [manifest, sceneCapture, stationCapture] = await Promise.all([
  json('manifest.json'), json('scenes/capture.json'), json('stations/manifest.json'),
]);
const sources = ['review-art.json', 'review-root.json', 'review-interior-people.json', 'review-acceptance.json',
  'review-interiors.json', 'review-scene-art.json', 'review-scene-root.json', 'review-stations.json'];
const records = (await Promise.all(sources.map(async source => {
  const value = await json(source);
  const rows = Array.isArray(value) ? value : value.rooms;
  assert.ok(Array.isArray(rows), source + ': an array of individual review records is required');
  return rows.map(row => ({ ...row, notes: row.notes ?? row.observations?.join('\n'), source }));
}))).flat();
const expected = [
  ...manifest.sheets.map(sheet => ({ file: sheet.file, category: 'person', identity: sheet.profile.identity, frames: sheet.frameCount,
    expectedFrames: sheet.actions.reduce((total, action) => total + manifest.frameCounts[action] * manifest.headings.length, 0) })),
  ...manifest.rooms.map(room => ({ file: room.file, category: 'interior', areaId: room.id })),
  ...sceneCapture.cases.map(scene => ({ file: `scenes/${scene.name}.png`, category: 'scene', name: scene.name, frames: scene.frames })),
  ...stationCapture.map(station => ({ file: `stations/${station.file}`, category: 'station', areaId: station.areaId,
    heading: station.heading, doorOpen: station.doorOpen, frames: 1 })),
];
assert.deepEqual(manifest.missing, [], 'Every placed actor has an authored design');
assert.deepEqual(sceneCapture.errors, [], 'Every scene capture completed without browser errors');
assert.equal(sceneCapture.cases.length, 17, 'All 17 event/opening scene sheets are present');
assert.equal(sceneCapture.cases.reduce((sum, scene) => sum + scene.frames, 0), 449, 'All 449 event/opening frames are present');
const stationKey = row => `${row.areaId}/${row.heading}/${row.doorOpen}`;
const stationCases = ['station-main-interior', 'station-neighbor-interior'].flatMap(areaId =>
  ['left', 'right'].flatMap(heading => [0, 1].map(doorOpen => stationKey({ areaId, heading, doorOpen }))));
assert.deepEqual(stationCapture.map(stationKey).sort(), stationCases.sort(), 'Both stations include both headings and both door states exactly once');
assert.equal(new Set(expected.map(row => row.file)).size, expected.length, 'Catalog image paths are unique');
assert.deepEqual(records.map(row => row.file).sort(), expected.map(row => row.file).sort(), 'Every image is reviewed exactly once');
for (const item of expected) {
  const record = records.find(row => row.file === item.file);
  assert.ok(['pass', 'passed', 'reviewed'].includes(record.status), item.file + ': review is not complete');
  assert.ok(record.notes?.length, item.file + ': review notes are required');
  const digest = createHash('sha256').update(await readFile(resolve(directory, item.file))).digest('hex');
  assert.equal(record.sha256, digest, item.file + ': reviewed image changed or has no recorded checksum');
  if (item.category === 'person') assert.equal(item.frames, item.expectedFrames, item.file + ': all action phases and directions must be present');
  if (item.category === 'scene' || item.category === 'station') {
    assert.equal(record.frames, item.frames, item.file + ': the review covers every captured frame');
  }
  if (item.category === 'station') {
    assert.equal(stationKey(record), stationKey(item), item.file + ': the reviewed station, heading and door state match the capture');
    assert.ok(Array.isArray(record.checks) && record.checks.length > 0, item.file + ': station inspection checks are required');
  }
}
const summary = {
  status: 'reviewed',
  placements: manifest.actors.length,
  characterSheets: manifest.sheets.length,
  characterFrames: manifest.sheets.reduce((sum, sheet) => sum + sheet.frameCount, 0),
  indoorAreas: manifest.rooms.length,
  sceneSheets: sceneCapture.cases.length,
  sceneFrames: sceneCapture.cases.reduce((sum, scene) => sum + scene.frames, 0),
  stationScenes: stationCapture.length,
  sources: sources.map(source => ({ file: source, images: records.filter(row => row.source === source).length })),
  checks: { everyImageReviewedOnce: true, imageChecksumsMatch: true, allActionPhasesPresent: true,
    allSceneFramesReviewed: true, allStationHeadingAndDoorStatesReviewed: true, sceneCaptureErrors: 0, missingAuthoredActors: 0 },
  records,
};
await writeFile(resolve(directory, 'review-summary.json'), JSON.stringify(summary, null, 2) + '\n');
await writeFile(resolve(directory, 'review-pending.json'), '[]\n');
const indexFile = resolve(directory, 'index.html'), html = await readFile(indexFile, 'utf8');
const status = `<p id="review-state">人物 ${summary.characterSheets} シート・${summary.characterFrames.toLocaleString('ja-JP')} コマ、屋内 ${summary.indoorAreas} 室、<a href="#scene-review">イベント ${summary.sceneSheets} シート・${summary.sceneFrames} コマ</a>、<a href="#station-review">駅の列車 ${summary.stationScenes} 場面</a>の個別目視が完了しています。全画像の照合値はレビュー時の記録と一致しました。<a href="review-summary.json">画像ごとの確認記録</a>。通しプレイとゲーム動作の結果は別途 README.md に記録します。</p>`;
let updated = html.includes('id="review-state"') ? html.replace(/<p id="review-state">.*?<\/p>/, status) : html.replace('</h1>', '</h1>' + status);
const escape = text => String(text).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
const imageEntry = (item, title) => `<details><summary>${escape(title)}</summary><p><a href="${escape(item.file)}">画像を原寸で開く</a></p><img loading="lazy" src="${escape(item.file)}" alt="${escape(title)}"></details>`;
const sceneGallery = `<section id="scene-review"><h2>イベント・オープニングの全コマ</h2><p>各場面を時刻ごとに並べた実描画です。イベント進行の実操作結果は別途記録します。</p>${expected.filter(item => item.category === 'scene').map(item => imageEntry(item, `${item.name} — ${item.frames} コマ`)).join('\n')}</section>`;
const stationGallery = `<section id="station-review"><h2>両駅の列車・乗降位置</h2><p>左右の進行方向とドア開閉を実際の Renderer で確認した静止画です。全旅程の実操作結果は別途記録します。</p>${expected.filter(item => item.category === 'station').map(item => imageEntry(item,
  `${item.areaId === 'station-main-interior' ? '本町駅' : '隣町駅'} / ${item.heading === 'left' ? '左向き' : '右向き'} / ドア${item.doorOpen ? '開' : '閉'}`)).join('\n')}</section>`;
for (const [id, section] of [['scene-review', sceneGallery], ['station-review', stationGallery]]) {
  const pattern = new RegExp(`<section id="${id}">[\\s\\S]*?<\\/section>`);
  updated = pattern.test(updated) ? updated.replace(pattern, section) : updated + '\n' + section;
}
// The capture preserves pre-introduction placement labels such as "友達".
// Include the two authored story names used by world/named-friends.ts.
const introducedNames = { haru: 'ハル', aoi: 'アオイ' };
const searchNames = Object.fromEntries([
  ...manifest.sheets.map(sheet => [sheet.file, [sheet.profile.identity, sheet.profile.label, introducedNames[sheet.profile.identity], sheet.actor?.name,
    ...sheet.placements.flatMap(actor => [actor.actorId, actor.name, actor.areaId])].filter(Boolean).join(' ')]),
  ...manifest.rooms.map(room => [room.file, `${room.name} ${room.id}`]),
  ...expected.filter(item => item.category === 'scene' || item.category === 'station').map(item =>
    [item.file, `${item.name ?? item.areaId} ${item.heading ?? ''}`]),
]);
const filter = '<p id="review-filter-row"><label for="review-filter">ID・名前で絞り込む</label><br><input id="review-filter" type="search" placeholder="例：ハル、home-family、駅" style="font:inherit;width:min(100%,32rem);padding:8px;box-sizing:border-box"> <output id="review-filter-count" aria-live="polite"></output></p>';
updated = updated.includes('id="review-filter-row"') ? updated.replace(/<p id="review-filter-row">.*?<\/p>/, filter) : updated.replace(status, status + filter);
const filterScript = `<script id="review-filter-script">{
const names = ${JSON.stringify(searchNames).replaceAll('<', '\\u003c')};
const input = document.getElementById('review-filter'), count = document.getElementById('review-filter-count');
const normalize = value => value.normalize('NFKC').toLocaleLowerCase('ja');
const entries = [...document.querySelectorAll('details')].map(element => ({ element,
  text: normalize(element.querySelector('summary').textContent + ' ' + (names[element.querySelector('img')?.getAttribute('src')] ?? '')) }));
const update = () => {
  const words = normalize(input.value).trim().split(/\\s+/).filter(Boolean);
  let visible = 0;
  for (const entry of entries) { entry.element.hidden = !words.every(word => entry.text.includes(word)); if (!entry.element.hidden) visible++; }
  for (const id of ['scene-review', 'station-review']) {
    const section = document.getElementById(id); section.hidden = ![...section.querySelectorAll('details')].some(element => !element.hidden);
  }
  count.textContent = visible + ' / ' + entries.length + ' 件';
};
input.addEventListener('input', update); update();
}</script>`;
updated = updated.includes('id="review-filter-script"') ? updated.replace(/<script id="review-filter-script">[\s\S]*?<\/script>/, filterScript) : updated + '\n' + filterScript;
await writeFile(indexFile, updated);
console.log(`PASS ${summary.characterSheets} character sheets / ${summary.characterFrames} character frames / ${summary.indoorAreas} interiors / ${summary.sceneSheets} scene sheets / ${summary.sceneFrames} scene frames / ${summary.stationScenes} station scenes: individual review records and image checksums match`);
