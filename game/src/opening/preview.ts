/** オープニング候補 3 案の比較用ページ。上の切り替え欄は確認専用で、採用後のゲーム画面には含めない。 */
import { OPENING_THEME } from '../audio/song';
import { BgmPlayer } from '../audio/synth';
import type { ArtId } from './art';
import { parseVariant, VARIANT_IDS, type VariantId } from './core';
import { startOpening, type OpeningHandle } from './opening';

/** 本編の保存キー（game/src/app/save-store.ts）。有無を読むだけで、書き換えない。 */
const SAVE_KEY = 'slg-map-save-v1';
const NAMES: Record<VariantId, string> = { a: '案A 落とし穴に落ちる', b: '案B 分かれ道', c: '案C 穴の底から' };

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const params = new URLSearchParams(location.search);
let variant = parseVariant(params.get('v'));
let handle: OpeningHandle | undefined;
const explicit = { save: params.has('save'), motion: params.has('motion') };
/** オープニングの曲は案Cの時刻に合わせて作ってある（docs/features/bgm.md）。 */
const bgm = new BgmPlayer(OPENING_THEME);
const hasBgm = (id: VariantId) => id === 'c';
const tap = $<HTMLButtonElement>('opening-tap');

function storedSave(): boolean {
  try { return localStorage.getItem(SAVE_KEY) !== null; } catch { return false; }
}

const saveToggle = $<HTMLInputElement>('pv-save'), motionToggle = $<HTMLInputElement>('pv-motion');
const status = $('pv-status'), tabs = $('pv-tabs');
saveToggle.checked = params.has('save') ? params.get('save') === '1' : storedSave();
motionToggle.checked = params.has('motion')
  ? params.get('motion') === 'reduce'
  : matchMedia('(prefers-reduced-motion: reduce)').matches;

for (const id of VARIANT_IDS) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = NAMES[id]; b.dataset.v = id;
  b.addEventListener('click', () => { variant = id; gate(); });
  tabs.append(b);
}

/** BGM のある案は「タップで開始」を挟み、押したら演出と曲を同時に始める。ない案はすぐ始める。 */
function gate(): void {
  generation++;
  handle?.destroy();
  handle = undefined;
  bgm.stop();
  tap.hidden = !hasBgm(variant);
  if (tap.hidden) void start(); else tap.focus({ preventScroll: true });
}

let generation = 0;
async function start(): Promise<void> {
  // 画像の読み込み待ち中に切り替えられても、古い再生を残さない。
  const mine = ++generation;
  handle?.destroy();
  handle = undefined;
  bgm.stop();
  for (const b of tabs.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === variant));
  // 明示された設定だけを URL に残す。自動で書くと、次に開いたとき端末の設定より優先されてしまう。
  const next = new URLSearchParams({ v: variant });
  if (explicit.save) next.set('save', saveToggle.checked ? '1' : '0');
  if (explicit.motion) next.set('motion', motionToggle.checked ? 'reduce' : 'full');
  history.replaceState(null, '', `?${next}`);
  status.textContent = '';
  const started = await startOpening({
    stage: $('opening'), canvas: $<HTMLCanvasElement>('opening-view'),
    skipButton: $<HTMLButtonElement>('opening-skip'), menu: $('opening-menu'),
    variant, hasSave: saveToggle.checked, reducedMotion: motionToggle.checked,
    onSelect: (id) => {
      status.textContent = `「${id === 'new' ? 'はじめから' : 'つづきから'}」を選択（プレビューでは本編を開始しません）`;
    },
  });
  if (mine !== generation) { started.destroy(); return; }
  handle = started;
  if (hasBgm(variant) && !motionToggle.checked) bgm.play();
  // 画像が届いていない素材は仮の絵で動く。どちらで描いているかを確認できるようにする。
  const used: Record<VariantId, readonly ArtId[]> = { a: ['a-street', 'a-pit', 'dust'], b: ['a-pit', 'dust'], c: ['c-pitwall', 'c-sky', 'c-town', 'dust'] };
  const code = used[variant].filter((id) => handle!.art.source(id) === 'code');
  $('pv-art').textContent = code.length ? `仮の絵：${code.join('、')}` : '';
}

tap.addEventListener('click', () => { tap.hidden = true; void start(); });
$('pv-replay').addEventListener('click', () => {
  if (!handle) return;
  handle.replay();
  bgm.stop();
  if (hasBgm(variant) && !motionToggle.checked) bgm.play();
});
saveToggle.addEventListener('change', () => { explicit.save = true; gate(); });
motionToggle.addEventListener('change', () => { explicit.motion = true; gate(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) bgm.suspend(); else bgm.resume(); });
gate();
